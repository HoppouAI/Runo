import { z } from "zod";
import { EngineState } from "./engine";
import { yue2AbcMax } from "./yue2";

export const flashAttribution = { label: "ACE Music", url: "https://acemusic.ai" } as const;

export const flashLmPrecisions = ["16", "8", "4"] as const;
export const FlashLmPrecision = z.enum(flashLmPrecisions);
export type FlashLmPrecision = z.infer<typeof FlashLmPrecision>;

export const flashFiles = {
  lm: { "16": "lm", "8": "lm-Q8_0", "4": "lm-Q4_K_M" } as Record<FlashLmPrecision, string>,
  dit: "dit",
  decoder: "decoder",
  drafter: "drafter",
  translator: "translator",
  encoder: "encoder",
  encoderMs2: "encoder-ms2",
  hissy: "hissyfilter",
  audiotok: "lm-audiotok",
  audiotokQ8: "lm-audiotok-Q8_0",
  audiotokLora: "audiotok-lora",
  audiotokProjector: "audiotok-proj",
} as const;

export const flashReferenceLoras = ["Reference Slot v2.safetensors", "Reference Flash.safetensors"] as const;
export const pickReferenceLora = (installed: readonly string[]) => flashReferenceLoras.find((file) => installed.includes(file)) ?? "";

export const flashKeepModes =["extend", "sample", "voice", "replace"] as const;
export type FlashKeepMode = (typeof flashKeepModes)[number];
export type FlashKeep = { mode: FlashKeepMode; songId: string; start: number; end: number; auto: boolean; add: number };
export const flashKeepLimits = { min: 4, voice: 30, extend: 60, join: 1, gapMin: 3, gapMax: 90, after: 2 } as const;

export const flashRecordingNoise = (recording: number) => Math.round((1 - 0.45 * Math.min(100, Math.max(0, recording)) / 100) * 1000) / 1000;

export const flashLmModels = ["stock", "king-balance", "king-diverse"] as const;
export const FlashLmModel = z.enum(flashLmModels);
export type FlashLmModel = z.infer<typeof FlashLmModel>;
export const flashLmModelInfo: Record<FlashLmModel, { label: string; hint: string; stem: string }> = {
  stock: { label: "Stock", hint: "The release weights", stem: "lm" },
  "king-balance": { label: "King Balance", hint: "A preview post-train by longyu1315 aimed at production quality and more variety between takes. Trained with the score step off", stem: "lm-king-balance" },
  "king-diverse": { label: "King Diverse", hint: "King Balance's sibling by longyu1315, trained on a smaller set and aimed at the most variety between takes. Trained with the score step off", stem: "lm-king-diverse" },
};
export const flashLmFile = (model: FlashLmModel, bits: FlashLmPrecision) => flashFiles.lm[bits].replace(/^lm/, flashLmModelInfo[model].stem);

export const flashSamplers =["ab3", "ab3x30", "midpoint", "er_sde", "euler16", "euler50"] as const;
export const FlashSampler = z.enum(flashSamplers);
export type FlashSampler = z.infer<typeof FlashSampler>;
export type FlashEngineSampler = "ab3" | "midpoint" | "er_sde" | "euler16" | "euler50";
export const flashSamplerInfo: Record<FlashSampler, { label: string; steps: number; engine: FlashEngineSampler; hint: string }> = {
  ab3: { label: "AB3, 15 steps", steps: 15, engine: "ab3", hint: "The recipe Flash was evaluated with, 16 model passes" },
  ab3x30: { label: "AB3, 30 steps", steps: 30, engine: "ab3", hint: "Same solver with twice the steps, 31 passes, the render takes about twice as long" },
  midpoint: { label: "Midpoint, 15 steps", steps: 15, engine: "midpoint", hint: "A second model pass in the middle of every step, like the YuE2 midpoint solver. 30 passes, the render takes about twice as long" },
  er_sde: { label: "ER-SDE, 16 steps", steps: 16, engine: "er_sde", hint: "Adds a little fresh noise every step, like the ER-SDE solver for ACE-Step and YuE2. Same cost as AB3, 16 model passes" },
  euler16: { label: "Euler, 16 steps", steps: 16, engine: "euler16", hint: "Plain Euler at the same cost, a little softer" },
  euler50: { label: "Euler, 50 steps", steps: 50, engine: "euler50", hint: "About three times the render time for small gains" },
};
export const flashSamplerFor = (engine: unknown, steps: unknown): FlashSampler | null => flashSamplers.find((s) => flashSamplerInfo[s].engine === engine && flashSamplerInfo[s].steps === steps) ?? flashSamplers.find((s) => flashSamplerInfo[s].engine === engine) ?? null;

export const flashHearsInfluence = 42;
export const flashReferenceWeight = (influence: number) => {
  const v = Math.min(100, Math.max(0, influence));
  return Math.round((v <= flashHearsInfluence ? v / flashHearsInfluence : v <= 50 ? 1 + (v - flashHearsInfluence) * 0.025 : 1.2 + (v - 50) * 0.046) * 1e4) / 1e4;
};
export const flashRemixWeight = (influence: number) => Math.round((1 + Math.min(100, Math.max(0, influence)) / 100) * 1e4) / 1e4;
export const flashRemixInfluence = (weight: number) => Math.min(1, Math.max(0, weight - 1));
export const flashReferenceInfluence = (weight: number) => Math.min(1, Math.max(0, (weight <= 1 ? weight * flashHearsInfluence : weight <= 1.2 ? flashHearsInfluence + (weight - 1) / 0.025 : 50 + (weight - 1.2) / 0.046) / 100));

export const flashLoopDepths = [1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;
export const FlashLoopDepth = z.union([z.literal(1), z.literal(1.25), z.literal(1.5), z.literal(1.75), z.literal(2), z.literal(2.5), z.literal(3)]);
export type FlashLoopDepth = z.infer<typeof FlashLoopDepth>;

export const flashReferenceLengths = [20, 40, 60, 90, 120, 0] as const;
export const FlashReferenceSeconds = z.union([z.literal(20), z.literal(40), z.literal(60), z.literal(90), z.literal(120), z.literal(0)]);
export type FlashReferenceSeconds = z.infer<typeof FlashReferenceSeconds>;

export const flashReferenceHides = [0, 10, 20, 30] as const;
export const FlashReferenceHide = z.union([z.literal(0), z.literal(10), z.literal(20), z.literal(30)]);
export type FlashReferenceHide = z.infer<typeof FlashReferenceHide>;

export const flashRenderHears = [0, 20, 40, 80] as const;
export const FlashRenderHears = z.union([z.literal(0), z.literal(20), z.literal(40), z.literal(80)]);
export type FlashRenderHears = z.infer<typeof FlashRenderHears>;

export const flashDehissLevels =[0, 0.5, 1, 1.5, 2] as const;
export const FlashDehiss = z.union([z.literal(0), z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]);
export type FlashDehiss = z.infer<typeof FlashDehiss>;

export const flashReferenceParts = ["spread", "chorus", "start", "verse", "loudest", "middle", "end"] as const;
export const FlashReferencePart = z.enum(flashReferenceParts);
export type FlashReferencePart = z.infer<typeof FlashReferencePart>;
export const flashReferencePartInfo: Record<FlashReferencePart, { label: string; hint: string }> = {
  spread: { label: "Clips across the song, default", hint: "Whole phrases from sections at the front, middle and back of the song, cut on the bar lines" },
  chorus: { label: "First chorus", hint: "Starts where the first chorus does, the fullest stretch of most songs" },
  start: { label: "Start of the song", hint: "Starts at the very beginning, intro included" },
  verse: { label: "First verse", hint: "Starts where the first verse does, usually a quieter and sparser arrangement" },
  loudest: { label: "Loudest part", hint: "Finds the loudest stretch of that length, wherever it is" },
  middle: { label: "Middle of the song", hint: "Centers the clip on the middle of the song" },
  end: { label: "End of the song", hint: "The last stretch of the song, outro included" },
};

export const FlashSettings = z.object({
  bits: FlashLmPrecision.default("16"),
  model: FlashLmModel.default("stock").catch("stock"),
  loops: FlashLoopDepth.default(2),
  drafter: z.boolean().default(false),
  sampler: FlashSampler.default("ab3"),
  score: z.boolean().default(true),
  audioInfluence: z.boolean().default(true),
  voicePick: z.boolean().default(false),
  referenceVocals: z.boolean().default(true),
  referenceSeconds: FlashReferenceSeconds.default(40),
  referencePart: FlashReferencePart.default("spread"),
  referenceHide: FlashReferenceHide.default(0),
  coverLora: z.boolean().default(false),
  audiotok: z.boolean().default(true),
  yue2Render: z.boolean().default(false),
  renderReference: z.boolean().default(true),
  renderHears: FlashRenderHears.default(80),
  dehiss: FlashDehiss.default(0),
});
export type FlashSettings = z.infer<typeof FlashSettings>;

export const FlashQuick = z.object({
  sampler: FlashSampler.nullable().default(null),
  score: z.boolean().nullable().default(null),
  rewrite: z.boolean().default(false),
  melodyOnly: z.boolean().default(false),
  keepStyle: z.boolean().default(false),
  recording: z.number().int().min(0).max(100).default(0),
  skipScore: z.boolean().default(false),
  remix: z.boolean().default(false),
  remixInfluence: z.number().int().min(0).max(100).default(50),
  remixLyrics: z.boolean().default(false),
  remixNoScore: z.boolean().default(false),
  remixSinger: z.boolean().default(false),
  originalBpm: z.boolean().default(true),
  dehiss: FlashDehiss.nullable().default(null),
  sourceScore: z.string().max(yue2AbcMax).default(""),
});
export type FlashQuick = z.infer<typeof FlashQuick>;

const FlashStageSampling = z.object({ temperature: z.number(), top_k: z.number().int(), top_p: z.number(), penalty: z.number(), window: z.number().int() }).partial();

export const FlashRequestInput = z.object({
  caption: z.string(),
  keep_caption: z.boolean().optional(),
  lyrics: z.string().default(""),
  duration: z.number().nullable().optional(),
  bpm: z.number().nullable().optional(),
  keyscale: z.string().optional(),
  timesignature: z.string().optional(),
  seed: z.number().int().optional(),
  abc: z.boolean().optional(),
  score: z.string().optional(),
  score_start: z.string().optional(),
  plan: z.string().optional(),
  plan_only: z.boolean().optional(),
  prior_caption: z.string().optional(),
  prior_lyrics: z.string().optional(),
  prior_plan: z.string().optional(),
  prior_score: z.string().optional(),
  prior_music: z.array(z.number().int()).optional(),
  priors: z.array(z.object({ caption: z.string(), lyrics: z.string(), plan: z.string(), score: z.string() })).optional(),
  prior_guidance: z.number().optional(),
  prior_stages: z.string().optional(),
  steps: z.number().int().optional(),
  sampler: z.enum(["ab3", "midpoint", "er_sde", "euler", "euler16", "euler50"]).optional(),
  stream: z.boolean().optional(),
  master: z.boolean().optional(),
  dehiss: z.number().optional(),
  loops: z.number().optional(),
  music: z.boolean().optional(),
  guidance: z.number().optional(),
  guidance_exclude: z.string().optional(),
  guidance_within: z.boolean().optional(),
  reference_guidance: z.number().optional(),
  reference_hide: z.number().optional(),
  reference: z.string().optional(),
  reference_tokens: z.array(z.number()).optional(),
  reference_lyrics: z.string().optional(),
  prefix_tokens: z.array(z.number()).optional(),
  prefix_yue: z.array(z.number()).optional(),
  prefix_latent: z.array(z.number()).optional(),
  suffix_tokens: z.array(z.number()).optional(),
  suffix_latent: z.array(z.number()).optional(),
  render_reference_tokens: z.array(z.number()).optional(),
  render_reference_latent: z.array(z.number()).optional(),
  init_latent: z.array(z.number()).optional(),
  init_noise: z.number().optional(),
  lora: z.string().optional(),
  lora_scale: z.number().optional(),
  dit_lora: z.string().optional(),
  dit_lora_scale: z.number().optional(),
  sampling: z.object({ plan: FlashStageSampling, abc: FlashStageSampling, music: FlashStageSampling }).partial().optional(),
  renderer: z.enum(["flash", "yue2"]).optional(),
  yue2: z.object({ tags: z.string(), lyrics: z.string(), model: z.string(), vae: z.string(), solver: z.string(), steps: z.number().int(), ref_tokens: z.array(z.number().int()), ref_latents: z.array(z.number()) }).partial().optional(),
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
  audio_offset: z.number().default(0),
  gain_db: z.number().default(0),
  music_tokens: z.number().default(0),
  plan_attempts: z.number().default(1),
  warnings: z.array(z.string()).default([]),
  seconds: z.number().default(0),
  precision: z.string().default(""),
  renderer: z.string().default("flash"),
});
export type FlashResult = z.infer<typeof FlashResult>;

export const FlashProps = z.object({
  version: z.string().default(""),
  device: z.string().default(""),
  precision: z.string().default(""),
  drafter: z.boolean().default(false),
  encoder: z.boolean().default(false),
  audiotok: z.boolean().default(false),
  audiotok_version: z.string().default(""),
  loops: z.number().int().default(2),
  max_loops: z.number().default(0),
  max_batch: z.number().int().default(1),
  parallel: z.number().int().default(1),
  yue2_renderer: z.boolean().default(false),
  render_reference: z.boolean().default(false),
  samplers: z.array(z.string()).default([]),
  loras: z.array(z.string()).default([]),
  dit_lora: z.boolean().default(false),
});
export type FlashProps = z.infer<typeof FlashProps>;

export const FlashStatus = z.object({
  state: EngineState,
  message: z.string().default(""),
  port: z.number().int(),
  device: z.string().default(""),
  precision: z.string().default(""),
  model: FlashLmModel.catch("stock"),
  loops: z.number().int().default(0),
  drafter: z.boolean().default(false),
  installed: z.object({ engine: z.boolean(), lm: z.array(FlashLmPrecision), models: z.record(z.string(), z.array(FlashLmPrecision)).default({}), dit: z.boolean(), decoder: z.boolean(), drafter: z.boolean(), translator: z.boolean().default(false), encoder: z.boolean().default(false), audiotok: z.boolean().default(false), hissy: z.boolean().default(false) }),
});
export type FlashStatus = z.infer<typeof FlashStatus>;
