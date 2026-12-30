import type { FxValues } from "./fx-core";
import type { Hit } from "./sources";

export type FollowAsk = { from: number; to: number; spb: number; hits: Hit[]; heard: boolean; values: (beat: number) => FxValues };
export type Follow = { rest: number; hold?: boolean; stops: (ask: FollowAsk) => number[]; at: (beat: number, ask: FollowAsk) => number[] };

const slots = 8;
const tiny = 1e-6;

export const noteStops = ({ from, to, hits }: FollowAsk) => hits.flatMap((h) => [h.beat, h.beat + h.length]).filter((beat) => beat > from && beat < to);

export const noSource = -1;
const heldChord = -2;

export function notesAt(beat: number, { hits, heard }: FollowAsk) {
  const notes = new Array<number>(slots).fill(heard ? 0 : noSource);
  hits.forEach((hit, i) => {
    if (hit.beat > beat + tiny || hit.beat + hit.length <= beat + tiny) return;
    if (!hit.pitch) notes[0] = heldChord;
    else if (!notes.includes(hit.pitch) && notes[0] !== heldChord) notes[i % slots] = hit.pitch;
  });
  return notes;
}
