import { z } from "zod";
import { coverRanges } from "./engine";
import { stripLyricCues } from "./lyric-cues";

export const coverPitchRange = { min: -12, max: 12 } as const;
export const coverTempoRange = { min: 50, max: 200 } as const;
export const coverMelodyMax = 0.5;

export const CoverOptions = z.object({
  melody: z.number().min(0).max(100).nullable().default(null),
  detail: z.boolean().default(false),
  pitch: z.number().int().min(coverPitchRange.min).max(coverPitchRange.max).default(0),
  tempo: z.number().min(coverTempoRange.min).max(coverTempoRange.max).nullable().default(null),
  guidance: z.number().min(1).max(5).nullable().default(null),
  styleBoost: z.number().min(1).max(10).nullable().default(null),
  blend: z.number().min(0).max(100).nullable().default(null),
});
export type CoverOptions = z.infer<typeof CoverOptions>;

export const coverOptionsDefault: CoverOptions = { melody: null, detail: false, pitch: 0, tempo: null, guidance: null, styleBoost: null, blend: null };
export const guidanceRange = { min: 1, max: 3, step: 0.25 } as const;
export const coverV2BoostRange = { min: 1, max: 5, step: 0.5 } as const;
export const coverV2BlendRange = { min: 0, max: 50, step: 5 } as const;
export const coverV2BlendSafe = 25;

export function coverV2BlendPasses(blend: number) {
  return blend > coverV2BlendSafe ? 1 + Math.round((blend - coverV2BlendSafe) / coverV2BlendRange.step) : 1;
}

export function coverV2BlendPercent(restart: number, passes: number) {
  return Math.round(restart * 100) + (Math.max(1, passes) - 1) * coverV2BlendRange.step;
}

export function autoMelody(audioInfluence: number) {
  const influence = audioInfluence / 100;
  return influence === 0 ? 0 : coverRanges.noise.min + coverRanges.noise.span * influence;
}

export function melodyFromPercent(percent: number) {
  return (percent / 100) * coverMelodyMax;
}

export const coverV2Keep = { min: 0.25, max: 0.5 } as const;
export const coverV2AutoRetention = 75;

export function coverV2KeepFor(percent: number) {
  return coverV2Keep.min + (percent / 100) * (coverV2Keep.max - coverV2Keep.min);
}

export function coverV2Retention(keep: number) {
  return Math.round(Math.min(100, Math.max(0, ((keep - coverV2Keep.min) / (coverV2Keep.max - coverV2Keep.min)) * 100)));
}

export const coverV3Limits = { min: 30, max: 580 } as const;
export const coverV3Listen = { min: 0.15, span: 0.85 } as const;

export function coverV3Strength(influence: number) {
  return influence >= 100 ? 1 : Math.round((coverV3Listen.min + coverV3Listen.span * (influence / 100)) * 10000) / 10000;
}

export function coverV3Influence(strength: number) {
  return Math.round(Math.min(100, Math.max(0, ((strength - coverV3Listen.min) / coverV3Listen.span) * 100)));
}

function sungWords(lyrics: string) {
  return stripLyricCues(lyrics)
    .split("\n")
    .filter((line) => line.trim() && !/^\s*\[.*\]\s*$/.test(line))
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
}

const clampV3 = (seconds: number) => Math.round(Math.min(coverV3Limits.max, Math.max(coverV3Limits.min, seconds)));

export function coverV3Range(sourceDuration: number, sourceLyrics: string, lyrics: string) {
  const from = sungWords(sourceLyrics);
  const to = sungWords(lyrics);
  const ratio = from > 0 && to > 0 ? Math.min(2, Math.max(0.5, to / from)) : 1;
  const base = sourceDuration * ratio;
  return { auto: clampV3(base + Math.max(10, base * 0.08)), min: clampV3(base + 5), max: clampV3(base * 1.15 + 12) };
}

export function coverV3TakeLength(range: { min: number; max: number }, seed: number) {
  const unit = seed >= 0 ? (Math.imul(seed, 2654435761) >>> 0) / 4294967296 : Math.random();
  return Math.round(range.min + (range.max - range.min) * unit);
}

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
