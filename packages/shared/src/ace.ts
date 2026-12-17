import { z } from "zod";

export const taskTypes = ["text2music", "cover", "cover-nofsq", "repaint", "lego", "extract", "complete", "remake"] as const;
export const TaskType = z.enum(taskTypes);
export type TaskType = z.infer<typeof TaskType>;

export const stemTracks = [
  "vocals",
  "backing_vocals",
  "drums",
  "bass",
  "guitar",
  "keyboard",
  "percussion",
  "strings",
  "synth",
  "fx",
  "brass",
  "woodwinds",
] as const;

export const instrumentalParts: StemTrack[] = ["drums", "bass", "guitar", "keyboard"];
export const StemTrack = z.enum(stemTracks);
export type StemTrack = z.infer<typeof StemTrack>;

export const stemLabels: Record<StemTrack, string> = {
  vocals: "Vocals",
  backing_vocals: "Backing Vocals",
  drums: "Drums",
  bass: "Bass",
  guitar: "Guitar",
  keyboard: "Keyboard",
  percussion: "Percussion",
  strings: "Strings",
  synth: "Synth",
  fx: "FX",
  brass: "Brass",
  woodwinds: "Woodwinds",
};

export const stemPresets: { id: string; label: string; tracks: StemTrack[] }[] = [
  { id: "vocals", label: "Vocals only", tracks: ["vocals"] },
  { id: "band", label: "Band", tracks: ["vocals", "drums", "bass", "guitar", "keyboard"] },
  { id: "all", label: "Everything", tracks: [...stemTracks] },
];

export const LmMode = z.enum(["generate", "inspire", "format"]);
export type LmMode = z.infer<typeof LmMode>;

export const OutputFormat = z.enum(["mp3", "wav16", "wav24", "wav32"]);
export type OutputFormat = z.infer<typeof OutputFormat>;

export const Solver = z.enum(["euler", "sde", "dpm3m", "stork4", "er_sde", "midpoint"]);
export type Solver = z.infer<typeof Solver>;

export const dcwModes = ["off", "low", "high", "double", "pix"] as const;
export const DcwMode = z.enum(dcwModes);
export type DcwMode = z.infer<typeof DcwMode>;

export const timestepsPattern = /^\s*(?:\d*\.?\d+\s*,\s*)+\d*\.?\d+\s*$/;

export const AceRequest = z.object({
  caption: z.string().default(""),
  lyrics: z.string().default(""),
  bpm: z.number().int().default(0),
  duration: z.number().default(0),
  keyscale: z.string().default(""),
  timesignature: z.string().default(""),
  vocal_language: z.string().default(""),
  seed: z.number().int().default(-1),
  lm_batch_size: z.number().int().min(1).default(1),
  synth_batch_size: z.number().int().min(1).max(9).default(1),
  lm_temperature: z.number().default(0.85),
  lm_cfg_scale: z.number().default(2),
  lm_top_p: z.number().default(0.9),
  lm_top_k: z.number().int().default(0),
  lm_repeat_penalty: z.number().min(0).optional(),
  lm_negative_prompt: z.string().default(""),
  use_cot_caption: z.boolean().default(true),
  audio_codes: z.string().default(""),
  lm_source_codes: z.string().optional(),
  lm_source_bpm: z.number().int().optional(),
  lm_source_keyscale: z.string().optional(),
  inference_steps: z.number().int().default(0),
  guidance_scale: z.number().default(0),
  shift: z.number().default(0),
  dcw_mode: z.string().optional(),
  dcw_scaler: z.number().optional(),
  dcw_high_scaler: z.number().optional(),
  custom_timesteps: z.string().optional(),
  latent_shift: z.number().optional(),
  latent_rescale: z.number().optional(),
  audio_cover_strength: z.number().min(0).max(1).default(1),
  cover_noise_strength: z.number().min(0).max(1).default(0),
  flow_edit: z.boolean().optional(),
  flow_edit_source_caption: z.string().optional(),
  flow_edit_source_lyrics: z.string().optional(),
  source_lyrics: z.string().optional(),
  remake_before: z.boolean().optional(),
  flow_edit_n_min: z.number().min(0).max(1).optional(),
  flow_edit_n_max: z.number().min(0).max(1).optional(),
  flow_edit_n_avg: z.number().int().min(1).max(8).optional(),
  flow_edit_strength: z.number().min(0).max(8).optional(),
  flow_edit_renorm: z.number().min(0).max(1).optional(),
  style_boost: z.number().min(0).max(10).optional(),
  flow_edit_restart: z.number().min(0).max(1).optional(),
  flow_edit_restart_repeats: z.number().int().min(1).max(8).optional(),
  repainting_start: z.number().default(0),
  repainting_end: z.number().default(-1),
  task_type: TaskType.default("text2music"),
  track: z.string().default(""),
  solver: Solver.default("euler"),
  lm_mode: LmMode.default("generate"),
  output_format: OutputFormat.default("mp3"),
  mp3_bitrate: z.number().int().default(320),
  synth_model: z.string().default(""),
  lm_model: z.string().default(""),
  vae_model: z.string().optional(),
  vae: z.string().optional(),
  skip_decode: z.boolean().optional(),
  adapter: z.string().default(""),
  adapter_scale: z.number().default(1),
});
export type AceRequest = z.infer<typeof AceRequest>;
export type AceRequestInput = z.input<typeof AceRequest>;

export const AceJobStatus = z.enum(["running", "done", "failed", "cancelled"]);
export type AceJobStatus = z.infer<typeof AceJobStatus>;

export const AceProps = z.object({
  models: z.object({
    lm: z.array(z.string()).default([]),
    embedding: z.array(z.string()).default([]),
    dit: z.array(z.string()).default([]),
    vae: z.array(z.string()).default([]),
    sep: z.array(z.string()).default([]),
  }),
  adapters: z.array(z.string()).default([]),
  cli: z.object({ max_batch: z.number().int().default(1) }).partial().default({}),
  default: z.record(z.string(), z.unknown()).default({}),
});
export type AceProps = z.infer<typeof AceProps>;
