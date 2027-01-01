import { z } from "zod";
import type { StudioScale } from "./studio";

export const studioListenFiles = [
  { path: "common/studio-afx-rep.gguf", label: "Effect listener" },
  { path: "common/studio-fx-encoder.gguf", label: "Second effect listener" },
];
export type StudioMatchSetup = { missing: string[]; listens: boolean; engine: boolean };

export type StudioMatchEffect = { type: string; params: Record<string, number>; rest: Record<string, number>; moves?: Record<string, number[]> };
export type StudioMatchPart = { from: number; to: number; sound: number };

const piece = z.object({ assetId: z.string().max(64), from: z.number().min(0).max(36000), seconds: z.number().min(0).max(36000) });

export const StudioMatchRequest = z.object({
  reference: z.array(piece).min(1).max(200),
  target: z.array(piece).min(1).max(200),
  bpm: z.number().min(20).max(400).default(120),
  tune: z.boolean().default(false),
  follow: z.boolean().default(false),
  notes: z.array(z.boolean()).length(12).nullable().default(null),
});
export type StudioMatchRequest = z.infer<typeof StudioMatchRequest>;

export type StudioMatchScore = { tone: number; width: number; dynamics: number; space: number };
export type StudioMatchTune = { use: "tune" | "same" | "loose"; amount: number; detune: number; key: { key: number; scale: StudioScale } | null; reference: number; before: number; after: number };
export type StudioMatchResult = { effects: StudioMatchEffect[]; parts: StudioMatchPart[]; tune: StudioMatchTune | null; before: StudioMatchScore; after: StudioMatchScore; together: boolean; listened: boolean; emptyAbove: number };
export type StudioMatchState = { id: string; stage: "waiting" | "running" | "done" | "failed"; doing: string; progress: number; error: string; result: StudioMatchResult | null };

const logKeys = new Set(["cut", "cutoff", "ratio"]);

export const inSound = ({ params, moves = {} }: StudioMatchEffect, sound: number) => ({ ...params, ...Object.fromEntries(Object.entries(moves).map(([key, values]) => [key, values[sound] ?? (params[key] as number)])) });

export function atStrength({ params, rest }: Pick<StudioMatchEffect, "params" | "rest">, strength: number) {
  const s = Math.max(0, Math.min(1, strength));
  return Object.fromEntries(
    Object.entries(params).map(([key, full]) => {
      const none = rest[key];
      if (none === undefined || s === 1) return [key, full];
      const value = logKeys.has(key) && none > 0 && full > 0 ? none * (full / none) ** s : none + (full - none) * s;
      return [key, Math.round(value * 10) / 10];
    }),
  );
}
