import { z } from "zod";
import { coverRanges } from "./engine";

export const coverPitchRange = { min: -12, max: 12 } as const;
export const coverTempoRange = { min: 50, max: 200 } as const;
export const coverMelodyMax = 0.5;

export const CoverOptions = z.object({
  melody: z.number().min(0).max(100).nullable().default(null),
  detail: z.boolean().default(false),
  remix: z.boolean().default(false),
  pitch: z.number().int().min(coverPitchRange.min).max(coverPitchRange.max).default(0),
  tempo: z.number().int().min(coverTempoRange.min).max(coverTempoRange.max).nullable().default(null),
});
export type CoverOptions = z.infer<typeof CoverOptions>;

export const coverOptionsDefault: CoverOptions = { melody: null, detail: false, remix: false, pitch: 0, tempo: null };

export function autoMelody(audioInfluence: number) {
  const influence = audioInfluence / 100;
  return influence === 0 ? 0 : coverRanges.noise.min + coverRanges.noise.span * influence;
}

export function melodyFromPercent(percent: number) {
  return (percent / 100) * coverMelodyMax;
}

export const remixKeepMax = 0.5;

export function melodyToPercent(noise: number) {
  return Math.round((noise / coverMelodyMax) * 100);
}

const noteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const noteIndex: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };

export function transposeKey(keyscale: string, semitones: number) {
  const text = keyscale.trim();
  if (!text || semitones === 0) return text;
  const match = /^([A-Ga-g])([#b♭♯]?)\s*(.*)$/.exec(text);
  if (!match) return text;
  const letter = match[1]!.toUpperCase();
  const accidental = match[2] === "♭" ? "b" : match[2] === "♯" ? "#" : match[2] ?? "";
  const base = noteIndex[`${letter}${accidental}`];
  if (base === undefined) return text;
  const next = (((base + semitones) % 12) + 12) % 12;
  const rest = match[3]?.trim() ?? "";
  return rest ? `${noteNames[next]} ${rest}` : noteNames[next]!;
}

export function scaledBpm(bpm: number, tempoPercent: number) {
  return bpm > 0 ? Math.round((bpm * tempoPercent) / 100) : 0;
}
