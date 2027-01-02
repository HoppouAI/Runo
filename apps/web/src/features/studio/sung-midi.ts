import type { StudioNote } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { addTrack, say } from "./actions";
import { loadReading } from "./engine/assets";
import { loudOf } from "./engine/voice-read";
import { findRegion, newRegion, secondsPerBeat } from "./model";
import { useStudio } from "./studio-store";
import { chosenNotes, sungTime } from "./sung-edits";
import { midiNotes } from "./sung-math";

export async function notesOfVoice(regionId: string, ids: string[] = []): Promise<StudioNote[] | null> {
  const assetId = findRegion(useStudio.getState().doc, regionId)?.region.assetId;
  if (!assetId) return null;
  const reading = await loadReading(assetId);
  const { doc } = useStudio.getState();
  const region = findRegion(doc, regionId)?.region;
  if (!region) return null;
  const spb = secondsPerBeat(doc.bpm);
  return midiNotes(region, chosenNotes(region, ids, spb), sungTime(region, spb), (n) => loudOf(reading, n));
}

export async function makeMidi(regionId: string, ids: string[] = []) {
  try {
    const notes = await notesOfVoice(regionId, ids);
    const { doc, set } = useStudio.getState();
    const found = findRegion(doc, regionId);
    if (!notes || !found) return;
    const { region, track } = found;
    if (notes.length === 0) {
      toast.error("No sung notes were found in that region");
      return;
    }
    const name = `${region.name} MIDI`.slice(0, 200);
    const made = newRegion({ kind: "midi", name, start: region.start, length: region.length, loop: region.loop, notes });
    useStudio.getState().selectTrack(track.id);
    addTrack("instrument", { name, regions: [made] }, "none");
    set({ regionIds: [made.id], noteIds: [], bottom: "midi" });
    toast.success(`${notes.length} notes added on a new instrument track`);
  } catch (err) {
    say(err);
  }
}
