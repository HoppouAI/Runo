import type { StudioRegion } from "@runo/shared";
import { assetBuffer } from "./engine/assets";
import { clamp, secondsPerBeat, type GridSize } from "./model";
import { useStudio } from "./studio-store";
import { chosenNotes, sungNotes, sungTime } from "./sung-edits";
import { asSung, boundsOf, shiftNotes, timed, timeRoom, type SungTime } from "./sung-math";

export { shiftNotes, sizeNote, sizeRoom, snapSeconds, timeRoom, type Side } from "./sung-math";

export const timingGrids: GridSize[] = ["1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32"];

export const regionBounds = (region: StudioRegion, time: SungTime) => boundsOf(region, time, assetBuffer(region.assetId)?.duration ?? Infinity);

export function correctTiming(region: StudioRegion, ids: string[], grid: GridSize, strength: number) {
  const { doc, editRegion } = useStudio.getState();
  const spb = secondsPerBeat(doc.bpm);
  const time = sungTime(region, spb);
  const chosen = new Set(chosenNotes(region, ids, spb).map((n) => n.id));
  editRegion(region.id, { sung: timed(region, sungNotes(region) ?? [], chosen, time, regionBounds(region, time), grid, strength) });
}

export function nudgeTime(region: StudioRegion, ids: string[], beats: number) {
  const { doc, editRegion } = useStudio.getState();
  const spb = secondsPerBeat(doc.bpm);
  const time = sungTime(region, spb);
  const notes = sungNotes(region) ?? [];
  const group = new Set(chosenNotes(region, ids, spb).map((n) => n.id));
  const by = clamp(time.secondsOf(beats) - time.secondsOf(0), ...timeRoom(notes, group, regionBounds(region, time)));
  if (Math.abs(by) > 1e-4) editRegion(region.id, { sung: shiftNotes(notes, group, by) }, "nudge");
}

export function resetNotes(region: StudioRegion, ids: string[]) {
  const group = new Set(ids);
  useStudio.getState().editRegion(region.id, (r) => ({ ...r, sung: asSung(sungNotes(r) ?? [], group) }));
}
