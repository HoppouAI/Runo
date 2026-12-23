import { create } from "zustand";
import type { StudioDoc, StudioRegion, StudioSungNote } from "@runo/shared";
import { assetBuffer, loadRegion, voiceReading } from "./engine/assets";
import { player } from "./engine/player";
import { findNotes, middleOf, type VoiceReading } from "./engine/voice-read";
import { clamp, dbToGain, findRegion, scaleNotes, secondsPerBeat, uid } from "./model";
import { useStudio } from "./studio-store";

export type EditorLook = { view: "wave" | "notes"; snap: boolean; listen: boolean };
export const useEditorLook = create<EditorLook>(() => ({ view: "wave", snap: true, listen: true }));

const fresh = new WeakMap<VoiceReading, StudioSungNote[]>();
const exact = (x: number) => Math.round(x * 1e4) / 1e4;

function freshNotes(reading: VoiceReading) {
  const hit = fresh.get(reading);
  if (hit) return hit;
  const notes = findNotes(reading).map((f, i) => ({ id: `s${i}`, start: exact(f.start), end: exact(f.end), pitch: exact(f.pitch), shift: 0, drift: 1, vibrato: 1, formant: 0, gain: 0, muted: false }));
  fresh.set(reading, notes);
  return notes;
}

const readingOf = (region: StudioRegion) => (region.assetId ? voiceReading(region.assetId) : null);

export function sungNotes(region: StudioRegion): StudioSungNote[] | null {
  if (region.sung) return region.sung;
  const reading = readingOf(region);
  return reading && freshNotes(reading);
}

export type SungTime = { beatOf: (seconds: number) => number; secondsOf: (beat: number) => number };

export function sungTime(region: StudioRegion, spb: number): SungTime {
  const total = assetBuffer(region.assetId)?.duration ?? 0;
  const flip = (seconds: number) => (region.reversed ? total - seconds : seconds);
  return { beatOf: (seconds) => (flip(seconds) / region.rate - region.offset) / spb, secondsOf: (beat) => flip((beat * spb + region.offset) * region.rate) };
}

export function inRegion(region: StudioRegion, note: StudioSungNote, time: SungTime) {
  const [a, b] = [time.beatOf(note.start), time.beatOf(note.end)];
  return Math.max(a, b) > 0.001 && Math.min(a, b) < (region.loop || region.length) - 0.001;
}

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

export const highest = 109;
export const lowest = 12;

const moved = (n: StudioSungNote, by: number): StudioSungNote => ({ ...n, shift: exact(clamp(n.shift + by, -24, 24)) });
export const moveAll = (notes: StudioSungNote[], group: Set<string>, by: number) => notes.map((n) => (group.has(n.id) ? moved(n, by) : n));

export function moveRoom(notes: StudioSungNote[], semitones: number): [number, number] {
  let down = -48;
  let up = 48;
  for (const n of notes) {
    const now = n.pitch + n.shift + semitones;
    down = Math.max(down, -24 - n.shift, lowest - now);
    up = Math.min(up, 24 - n.shift, highest - now);
  }
  return [Math.min(0, down), Math.max(0, up)];
}

export function moveSung(region: StudioRegion, ids: string[], by: number, merge = "") {
  const { doc, editRegion } = useStudio.getState();
  const chosen = chosenNotes(region, ids, secondsPerBeat(doc.bpm));
  const [down, up] = moveRoom(chosen, region.semitones);
  if (chosen.length === 0 || by < down - 0.001 || by > up + 0.001) return;
  const group = new Set(chosen.map((n) => n.id));
  editRegion(region.id, (r) => ({ ...r, sung: moveAll(sungNotes(r) ?? [], group, by) }), merge);
}

function nearestNote(pitch: number, doc: Pick<StudioDoc, "key" | "scale">, from = -Infinity, to = Infinity) {
  const allowed = doc.key === null ? null : scaleNotes(doc.key, doc.scale);
  let best = Math.round(pitch);
  let far = Infinity;
  for (let p = Math.floor(pitch) - 6; p <= Math.ceil(pitch) + 6; p++) {
    if (p < from || p > to || (allowed && !allowed.has(((p % 12) + 12) % 12)) || Math.abs(p - pitch) >= far) continue;
    best = p;
    far = Math.abs(p - pitch);
  }
  return best;
}

export function snappedMove(from: number, wanted: number, [down, up]: [number, number], doc: Pick<StudioDoc, "key" | "scale">) {
  return clamp(nearestNote(clamp(wanted, from + down, from + up), doc, from + down - 0.001, from + up + 0.001) - from, down, up);
}

export function corrected(n: StudioSungNote, doc: StudioDoc, semitones: number, center: number, steady: number): StudioSungNote {
  const now = n.pitch + n.shift + semitones;
  return { ...moved(n, (nearestNote(now, doc) - now) * center), drift: exact(Math.min(n.drift, 1 - steady)) };
}

function centered(region: StudioRegion, note: StudioSungNote): StudioSungNote {
  const reading = readingOf(region);
  if (!reading) return note;
  const pitch = middleOf(reading.notes, Math.round(note.start / reading.step), Math.round(note.end / reading.step));
  return pitch > 0 ? { ...note, pitch: exact(pitch) } : note;
}

export function splitNote(region: StudioRegion, id: string, seconds: number) {
  const at = exact(seconds);
  const right = uid();
  useStudio.getState().editRegion(region.id, (r) => ({
    ...r,
    sung: (sungNotes(r) ?? []).flatMap((n) => (n.id === id && at - n.start > 0.03 && n.end - at > 0.03 ? [centered(r, { ...n, end: at }), centered(r, { ...n, id: right, start: at })] : [n])),
  }));
}

export function joinNotes(region: StudioRegion, ids: string[]) {
  const picked = new Set(ids);
  useStudio.getState().editRegion(region.id, (r) => {
    const out: StudioSungNote[] = [];
    let open = false;
    for (const n of [...(sungNotes(r) ?? [])].sort((a, b) => a.start - b.start)) {
      const last = out[out.length - 1];
      if (open && last && picked.has(n.id)) {
        const longer = n.end - n.start > last.end - last.start ? n : last;
        out[out.length - 1] = centered(r, { ...longer, id: last.id, start: last.start, end: n.end });
      } else out.push(n);
      open = picked.has(n.id);
    }
    return { ...r, sung: out };
  });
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
  const from = Math.min(time.beatOf(note.start), time.beatOf(note.end)) * spb + region.offset;
  await player.listen(track.id, buffer, from, (note.end - note.start) / region.rate, dbToGain(region.gain));
}
