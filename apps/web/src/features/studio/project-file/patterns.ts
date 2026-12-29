import { studioPatternNames, type StudioNote, type StudioTrack } from "@runo/shared";
import { drumRows } from "../engine/drums";
import { padPitch, stepsPerBeat } from "../engine/schedule";
import { clamp } from "../model";

const maxSteps = 128;

export function patternsOf(found: StudioNote[][], beatsPerBar: number): StudioTrack["patterns"] {
  const perBar = beatsPerBar * stepsPerBeat;
  const slots = found.slice(0, studioPatternNames.length).map((notes) => {
    const at = (n: StudioNote) => Math.round(n.start * stepsPerBeat);
    const last = Math.max(0, ...notes.map(at));
    const bars = clamp(Math.floor(last / perBar) + 1, 1, Math.min(4, Math.floor(maxSteps / perBar)));
    const steps: Record<string, number[]> = {};
    for (const note of notes) {
      const key = drumRows[drumRows.length - 1 - (note.pitch - padPitch)]?.key;
      if (!key || at(note) >= bars * perBar) continue;
      const row = (steps[key] ??= Array.from({ length: bars * perBar }, () => 0));
      row[at(note)] = Math.max(row[at(note)] ?? 0, clamp(note.velocity, 0, 1));
    }
    return { bars, steps };
  });
  return Object.fromEntries(slots.map((slot, i) => [studioPatternNames[i], slot]));
}
