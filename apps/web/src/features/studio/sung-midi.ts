import type { StudioNote, StudioSungNote } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { addTrack, say } from "./actions";
import { loadReading } from "./engine/assets";
import type { VoiceReading } from "./engine/voice-read";
import { endOf, follows, placeOf } from "./engine/voice-time";
import { clamp, findRegion, newRegion, secondsPerBeat, uid } from "./model";
import { useStudio } from "./studio-store";
import { chosenNotes, sungTime } from "./sung-edits";

type Heard = { start: number; end: number; pitch: number; loud: number; tied: boolean };

function heard(notes: StudioSungNote[], semitones: number, { step, level }: VoiceReading) {
  const out: Heard[] = [];
  const sorted = [...notes].sort((a, b) => placeOf(a) - placeOf(b));
  sorted.forEach((n, i) => {
    let loud = 0;
    for (let f = Math.round(n.start / step); f < n.end / step; f++) loud = Math.max(loud, level[f] ?? 0);
    const before = sorted[i - 1];
    out.push({ start: placeOf(n), end: endOf(n), pitch: Math.round(n.pitch + n.shift + semitones), loud: loud * Math.pow(10, n.gain / 20), tied: !!before && follows(before, n) });
  });
  for (let i = 0; i < out.length; ) {
    const [n, before, after] = [out[i] as Heard, out[i - 1], out[i + 1]];
    if (n.end - n.start >= 0.075 || out.length === 1) i++;
    else if (after?.tied) {
      after.start = n.start;
      after.tied = n.tied;
      out.splice(i, 1);
    } else if (n.tied && before) {
      before.end = n.end;
      out.splice(i, 1);
    } else i++;
  }
  return out;
}

export async function makeMidi(regionId: string, ids: string[] = []) {
  try {
    const assetId = findRegion(useStudio.getState().doc, regionId)?.region.assetId;
    if (!assetId) return;
    const reading = await loadReading(assetId);
    const { doc, set } = useStudio.getState();
    const found = findRegion(doc, regionId);
    if (!found) return;
    const { region, track } = found;
    const spb = secondsPerBeat(doc.bpm);
    const time = sungTime(region, spb);
    const chosen = chosenNotes(region, ids, spb).filter((n) => !n.muted);
    const copies = chosen.filter((n) => n.lane);
    const shown = chosen.filter((n) => n.lane || !copies.some((c) => Math.min(endOf(c), endOf(n)) - Math.max(placeOf(c), placeOf(n)) > (endOf(n) - placeOf(n)) / 2));
    const list = heard(shown, region.semitones, reading);
    const loudest = Math.max(1e-6, ...list.map((n) => n.loud));
    const span = region.loop || region.length;
    const notes = list.flatMap((n): StudioNote[] => {
      const [a, b] = [time.beatOf(n.start), time.beatOf(n.end)].sort((x, y) => x - y) as [number, number];
      const start = Math.max(0, a);
      const length = Math.min(span, b) - start;
      return length > 0.02 ? [{ id: uid(), pitch: clamp(n.pitch, 0, 127), start, length, velocity: clamp(0.3 + 0.65 * Math.sqrt(n.loud / loudest), 0.05, 1) }] : [];
    });
    if (notes.length === 0) {
      toast.error("No sung notes were found in that region");
      return;
    }
    const name = `${region.name} MIDI`.slice(0, 200);
    const made = newRegion({ kind: "midi", name, start: region.start, length: region.length, loop: region.loop, notes });
    useStudio.getState().selectTrack(track.id);
    addTrack("instrument", { name, regions: [made] });
    set({ regionIds: [made.id], noteIds: [], bottom: "midi" });
    toast.success(`${notes.length} notes added on a new instrument track`);
  } catch (err) {
    say(err);
  }
}
