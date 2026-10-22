import { z } from "zod";
import { AceJobStatus, OutputFormat } from "./ace";
import { ditFile, EngineState, ModelQuality } from "./engine";

export const Yue2Cot = z.enum(["full", "melody", "off"]);
export type Yue2Cot = z.infer<typeof Yue2Cot>;

export const yue2CotInfo: Record<Yue2Cot, { label: string; short: string; body: string }> = {
  full: { label: "Melody and chords", short: "Full score", body: "Writes a full lead sheet before singing, the most coherent arrangements" },
  melody: { label: "Melody only", short: "Melody", body: "Plans just the vocal line, what covers use" },
  off: { label: "No plan", short: "None", body: "Straight to audio, fastest and loosest" },
};

export const yue2Steps = { fast: 16, quality: 32 } as const;

export const Yue2Sampling = z
  .object({
    temperature: z.number(),
    top_p: z.number(),
    top_k: z.number().int(),
    repetition_penalty: z.number(),
    penalty_window: z.number().int(),
    min_tokens: z.number().int(),
    max_tokens: z.number().int(),
  })
  .partial();
export type Yue2Sampling = z.infer<typeof Yue2Sampling>;

export const Yue2Request = z.object({
  style: z.string().default(""),
  lyrics: z.string().default(""),
  cot: Yue2Cot.default("full"),
  seed: z.number().int().optional(),
  abc: z.string().default(""),
  cfg_scale: z.number().nullable().default(null),
  ode_steps: z.number().int().default(0),
  output_format: OutputFormat.default("mp3"),
  mp3_bitrate: z.number().int().default(192),
  stage: z.enum(["plan", "semantic", "audio"]).default("audio"),
  model: z.string().default(""),
  abc_sampling: Yue2Sampling.optional(),
  semantic_sampling: Yue2Sampling.optional(),
});
export type Yue2Request = z.infer<typeof Yue2Request>;
export type Yue2RequestInput = z.input<typeof Yue2Request>;

export const Yue2Result = z.object({
  request: z
    .object({
      style: z.string().default(""),
      lyrics: z.string().default(""),
      cot: z.string().default("full"),
      seed: z.number().default(0),
      abc: z.string().default(""),
      cfg_scale: z.number().nullable().default(null),
      ode_steps: z.number().default(0),
      model: z.string().default(""),
    })
    .loose()
    .prefault({}),
  plan: z.object({ abc: z.string().default(""), external: z.boolean().default(false), truncated: z.boolean().default(false) }).loose().prefault({}),
  semantic: z.object({ tokens: z.number().default(0), truncated: z.boolean().default(false) }).loose().prefault({}),
  latent_frames: z.number().default(0),
  audio_seconds: z.number().default(0),
  total_seconds: z.number().default(0),
});
export type Yue2Result = z.infer<typeof Yue2Result>;

export const Yue2Transcription = z.object({
  abc: z.string().default(""),
  abc_error: z.string().default(""),
  duration_seconds: z.number().default(0),
  elapsed_seconds: z.number().default(0),
  stats: z.object({ melody_notes: z.number().default(0), vocal_notes: z.number().default(0), instrumental_notes: z.number().default(0), abc_measures: z.number().default(0) }).loose().prefault({}),
});
export type Yue2Transcription = z.infer<typeof Yue2Transcription>;

export const Yue2JobStatus = z.object({
  id: z.string().default(""),
  kind: z.string().default(""),
  status: AceJobStatus,
  progress: z.object({ stage: z.string().default(""), done: z.number().default(0), total: z.number().default(0) }).prefault({}),
  error: z.string().default(""),
});
export type Yue2JobStatus = z.infer<typeof Yue2JobStatus>;

const Yue2ModelEntry = z.object({ name: z.string(), quant: z.string().default(""), bytes: z.number().default(0) });

export const Yue2Props = z.object({
  models: z.object({
    lm: z.array(Yue2ModelEntry).default([]),
    vae: z.array(Yue2ModelEntry).default([]),
    transcriber: z.array(Yue2ModelEntry).default([]),
  }),
  loaded: z.object({ lm: z.string().default(""), vae: z.boolean().default(false), transcriber: z.boolean().default(false) }).prefault({}),
  devices: z.array(z.object({ name: z.string(), description: z.string().default(""), type: z.string().default(""), memory_free: z.number().default(0), memory_total: z.number().default(0) })).default([]),
  version: z.string().default(""),
});
export type Yue2Props = z.infer<typeof Yue2Props>;

export const yue2Qualities: ModelQuality[] = ["Q8_0", "BF16"];

export function yue2LmFile(quality: ModelQuality) {
  return ditFile("yue2", quality);
}

export const yue2Files = { vae: "yue2-vae-f16", transcriber: "sheetsage2-f16" } as const;

export const yue2Bytes: Record<string, number> = {
  "yue2-3b-q8_0": 3807465536,
  "yue2-3b-bf16": 7163809856,
  "yue2-vae-f16": 265381536,
  "sheetsage2-f16": 1357653312,
};

export const Yue2Status = z.object({
  state: EngineState,
  message: z.string().default(""),
  port: z.number().int(),
  device: z.string().default(""),
  installed: z.object({ engine: z.boolean(), lm: z.array(ModelQuality), vae: z.boolean(), transcriber: z.boolean() }),
  loaded: z.object({ lm: z.string().default(""), vae: z.boolean().default(false), transcriber: z.boolean().default(false) }).prefault({}),
});
export type Yue2Status = z.infer<typeof Yue2Status>;
