import { z } from "zod";
import { EngineState } from "./engine";

export const flashAttribution = { label: "ACE Music", url: "https://acemusic.ai" } as const;

export const flashLmPrecisions = ["16", "8", "4"] as const;
export const FlashLmPrecision = z.enum(flashLmPrecisions);
export type FlashLmPrecision = z.infer<typeof FlashLmPrecision>;

export const flashFiles = {
  lm: { "16": "lm", "8": "lm-Q8_0", "4": "lm-Q4_K_M" } as Record<FlashLmPrecision, string>,
  dit: "dit",
  decoder: "decoder",
  drafter: "drafter",
} as const;

const FlashStageSampling = z.object({ temperature: z.number(), top_k: z.number().int(), top_p: z.number(), penalty: z.number(), window: z.number().int() }).partial();

export const FlashRequestInput = z.object({
  caption: z.string(),
  lyrics: z.string().default(""),
  duration: z.number().nullable().optional(),
  bpm: z.number().nullable().optional(),
  keyscale: z.string().optional(),
  timesignature: z.string().optional(),
  seed: z.number().int().optional(),
  abc: z.boolean().optional(),
  score: z.string().optional(),
  steps: z.number().int().optional(),
  sampler: z.enum(["ab3", "euler", "euler16", "euler50"]).optional(),
  stream: z.boolean().optional(),
  sampling: z.object({ plan: FlashStageSampling, abc: FlashStageSampling, music: FlashStageSampling }).partial().optional(),
});
export type FlashRequestInput = z.infer<typeof FlashRequestInput>;

export const FlashResult = z.object({
  seed: z.number().default(0),
  plan: z.string().default(""),
  abc: z.string().default(""),
  metadata: z.record(z.string(), z.string()).default({}),
  caption: z.string().default(""),
  language: z.string().default(""),
  duration: z.number().default(0),
  audio_seconds: z.number().default(0),
  music_tokens: z.number().default(0),
  plan_attempts: z.number().default(1),
  warnings: z.array(z.string()).default([]),
  seconds: z.number().default(0),
  precision: z.string().default(""),
});
export type FlashResult = z.infer<typeof FlashResult>;

export const FlashProps = z.object({
  version: z.string().default(""),
  device: z.string().default(""),
  precision: z.string().default(""),
  drafter: z.boolean().default(false),
  max_batch: z.number().int().default(1),
});
export type FlashProps = z.infer<typeof FlashProps>;

export const FlashStatus = z.object({
  state: EngineState,
  message: z.string().default(""),
  port: z.number().int(),
  device: z.string().default(""),
  precision: z.string().default(""),
  installed: z.object({ engine: z.boolean(), lm: z.array(FlashLmPrecision), dit: z.boolean(), decoder: z.boolean(), drafter: z.boolean() }),
});
export type FlashStatus = z.infer<typeof FlashStatus>;
