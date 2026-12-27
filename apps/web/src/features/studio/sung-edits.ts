import { create } from "zustand";
import type { StudioRegion, StudioSungNote } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { assetBuffer, loadRegion, voiceReading } from "./engine/assets";
import { player } from "./engine/player";
import { sungFrom, type VoiceReading } from "./engine/voice-read";
import { endOf, lengthOf, placeOf } from "./engine/voice-time";
import { clamp, dbToGain, findRegion, secondsPerBeat, uid, type GridSize } from "./model";
import { useStudio } from "./studio-store";
import { centerOf, exact, inRegion, joinSung, moveAll, moveRoom, splitSung, sungTimeOf, type Center } from "./sung-math";

export { corrected, highest, inRegion, lowest, moveAll, moveRoom, snappedMove, type SungTime } from "./sung-math";

export type EditorLook = { view: "wave" | "notes"; snap: boolean; listen: boolean; grid: GridSize };
export const useEditorLook = create<EditorLook>(() => ({ view: "wave", snap: true, listen: true, grid: "1/16" }));

const fresh = new WeakMap<VoiceReading, StudioSungNote[]>();

function freshNotes(reading: VoiceReading) {
  const hit = fresh.get(reading);
  if (hit) return hit;
  const notes = sungFrom(reading);
  fresh.set(reading, notes);
  return notes;
}

const readingOf = (region: StudioRegion) => (region.assetId ? voiceReading(region.assetId) : null);

export function sungNotes(region: StudioRegion): StudioSungNote[] | null {
  if (region.sung) return region.sung;
  const reading = readingOf(region);
  return reading && freshNotes(reading);
}

export const sungTime = (region: StudioRegion, spb: number) => sungTimeOf(region, spb, assetBuffer(region.assetId)?.duration ?? 0);

export function chosenNotes(region: StudioRegion, ids: string[], spb: number) {
  const picked = new Set(ids);
  const time = sungTime(region, spb);
  const notes = sungNotes(region) ?? [];
  const own = notes.filter((n) => picked.has(n.id));
  return own.length > 0 ? own : notes.filter((n) => inRegion(region, n, time));
}

export function editSung(region: StudioRegion, ids: string[], change: (n: StudioSungNote) => StudioSungNote, merge = "") {
  const { doc, editRegion } = useStudio.getState();
  const picked = new Set(chosenNotes(region, ids, secondsPerBeat(doc.bpm)).map((n) => n.id));
  editRegion(region.id, (r) => ({ ...r, sung: (sungNotes(r) ?? []).map((n) => (picked.has(n.id) ? change(n) : n)) }), merge);
}

export function moveSung(region: StudioRegion, ids: string[], by: number, merge = "") {
  const { doc, editRegion } = useStudio.getState();
  const chosen = chosenNotes(region, ids, secondsPerBeat(doc.bpm));
  const [down, up] = moveRoom(chosen, region.semitones);
  if (chosen.length === 0 || by < down - 0.001 || by > up + 0.001) return;
  const group = new Set(chosen.map((n) => n.id));
  editRegion(region.id, (r) => ({ ...r, sung: moveAll(sungNotes(r) ?? [], group, by) }), merge);
}

function centered(region: StudioRegion): Center {
  const reading = readingOf(region);
  return reading ? centerOf(reading) : (note) => note;
}

export function splitNote(region: StudioRegion, id: string, seconds: number) {
  const right = uid();
  useStudio.getState().editRegion(region.id, (r) => {
    const sung = splitSung(sungNotes(r) ?? [], id, seconds, right, centered(r));
    return sung ? { ...r, sung } : r;
  });
}

export function joinNotes(region: StudioRegion, ids: string[]) {
  const picked = new Set(ids);
  useStudio.getState().editRegion(region.id, (r) => ({ ...r, sung: joinSung(sungNotes(r) ?? [], picked, centered(r)) }));
}

let asked = 0;

export async function hearNote(regionId: string, noteId: string) {
  const mine = ++asked;
  const found = findRegion(useStudio.getState().doc, regionId);
  const note = found && sungNotes(found.region)?.find((n) => n.id === noteId);
  if (!found || !note || player.playing) return;
  const { region, track } = found;
  const spb = secondsPerBeat(useStudio.getState().doc.bpm);
  const time = sungTime(region, spb);
  const buffer = await loadRegion(region).catch(() => null);
  if (!buffer || mine !== asked || player.playing) return;
  const from = Math.min(time.beatOf(placeOf(note)), time.beatOf(endOf(note))) * spb + region.offset;
  await player.listen(track.id, buffer, from, lengthOf(note) / region.rate, dbToGain(region.gain));
}

const inNotes = (region: StudioRegion | undefined): region is StudioRegion => region?.kind === "audio" && useStudio.getState().bottom === "editor" && useEditorLook.getState().view === "notes";

export function removeSung(region: StudioRegion, ids: string[]) {
  const { doc, editRegion, set } = useStudio.getState();
  const chosen = chosenNotes(region, ids, secondsPerBeat(doc.bpm));
  const gone = new Set(chosen.filter((n) => n.lane).map((n) => n.id));
  const own = new Set(chosen.filter((n) => !n.lane).map((n) => n.id));
  const quiet = gone.size === 0 && chosen.every((n) => n.muted);
  editRegion(region.id, (r) => ({ ...r, sung: (sungNotes(r) ?? []).filter((n) => !gone.has(n.id)).map((n) => (own.has(n.id) ? { ...n, muted: !quiet } : n)) }));
  if (gone.size > 0) set({ noteIds: ids.filter((id) => !gone.has(id)) });
}

export function copySung(region: StudioRegion | undefined, cut: boolean) {
  const { noteIds } = useStudio.getState();
  if (!inNotes(region) || !region.assetId || noteIds.length === 0) return false;
  const picked = new Set(noteIds);
  const notes = (sungNotes(region) ?? []).filter((n) => picked.has(n.id));
  if (notes.length === 0) return false;
  useStudio.setState({ sungClip: { region, notes: notes.map((n) => ({ ...n, muted: false })) }, clipboard: [], noteClipboard: [] });
  if (cut && !notes.every((n) => n.muted)) removeSung(region, noteIds);
  return true;
}

export function pasteSung(region: StudioRegion | undefined, trackId: string | null, head = player.position()) {
  const { sungClip, doc, editRegion, addRegion, set } = useStudio.getState();
  if (!sungClip) return false;
  const spb = secondsPerBeat(doc.bpm);
  const lanes = new Map<string, string>();
  const fresh = sungClip.notes.map((n) => {
    if (!lanes.has(n.lane)) lanes.set(n.lane, uid());
    return { ...n, id: uid(), lane: lanes.get(n.lane) as string };
  });
  const first = Math.min(...fresh.map(placeOf));
  const last = Math.max(...fresh.map(endOf));
  if (inNotes(region) && region.assetId === sungClip.region.assetId && head >= region.start && head < region.start + region.length) {
    const time = sungTime(region, spb);
    const total = assetBuffer(region.assetId)?.duration ?? last;
    const beat = head - region.start;
    const at = time.secondsOf(region.loop ? beat % region.loop : beat);
    const by = clamp(at - (region.reversed ? last : first), -first, Math.max(-first, total - last));
    const added = fresh.map((n) => ({ ...n, move: exact(n.move + by) }));
    editRegion(region.id, (r) => ({ ...r, sung: [...(sungNotes(r) ?? []), ...added] }));
    set({ noteIds: added.map((n) => n.id) });
    return true;
  }
  const track = doc.tracks.find((t) => t.id === trackId);
  if (track?.type !== "audio") {
    toast.error("Pick an audio track to paste the sung notes into");
    return true;
  }
  const source = { ...sungClip.region, offset: 0 };
  const time = sungTime(source, spb);
  const [from, to] = [time.beatOf(first), time.beatOf(last)].sort((a, b) => a - b) as [number, number];
  const lead = Math.min(0.4 / spb, from, head);
  const added = { ...source, id: uid(), start: head - lead, offset: (from - lead) * spb, length: to - from + lead + 0.25 / spb, loop: 0, fadeIn: 0, fadeOut: 0, sung: fresh };
  addRegion(track.id, added);
  set({ noteIds: fresh.map((n) => n.id) });
  return true;
}
