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

export const Yue2Solver = z.enum(["midpoint", "er_sde"]);
export type Yue2Solver = z.infer<typeof Yue2Solver>;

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
  abc_prefix: z.string().optional(),
  cfg_scale: z.number().nullable().default(null),
  ode_steps: z.number().int().default(0),
  solver: Yue2Solver.optional(),
  output_format: OutputFormat.default("mp3"),
  mp3_bitrate: z.number().int().default(320),
  stage: z.enum(["plan", "semantic", "audio"]).default("audio"),
  model: z.string().default(""),
  vae: z.string().optional(),
  abc_sampling: Yue2Sampling.optional(),
  semantic_sampling: Yue2Sampling.optional(),
  stream: z.boolean().optional(),
  blend: z.number().min(0).max(1).optional(),
  prompt_tokens: z.array(z.number().int()).optional(),
  cut_prompt: z.boolean().optional(),
  blend_abc: z.string().optional(),
  blend_lyrics: z.string().optional(),
  cfg_lyrics: z.number().optional(),
});
export type Yue2Request = z.infer<typeof Yue2Request>;
export const yue2DualDefaults = { music: 2.4, lyrics: 1.6 } as const;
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

export const NoteGrid = z.object({ bpm: z.number().min(20).max(400), beats: z.number().int().min(1).max(16), seconds: z.number().min(0), key: z.string().regex(/^[A-G][#b]?:(major|minor)$/) });
export type NoteGrid = z.infer<typeof NoteGrid>;

export const Yue2Transcription = z.object({
  abc: z.string().default(""),
  abc_error: z.string().default(""),
  duration_seconds: z.number().default(0),
  elapsed_seconds: z.number().default(0),
  stats: z.object({ melody_notes: z.number().default(0), vocal_notes: z.number().default(0), instrumental_notes: z.number().default(0), abc_measures: z.number().default(0) }).loose().prefault({}),
  midis: z.record(z.string(), z.string()).default({}),
  playback: z.object({ measures: z.array(z.object({ start: z.number(), end: z.number() })).default([]) }).optional(),
  spelling: z.number().default(1),
  transcriber: z.string().default("sheetsage2-f16"),
});
export const yue2SpellingVersion = 3;
export type Yue2Transcription = z.infer<typeof Yue2Transcription>;

export const yue2AbcMax = 60000;
export const yue2KeepMax = 24;

export const Yue2ScoreMode = z.enum(["melody", "full"]);
export type Yue2ScoreMode = z.infer<typeof Yue2ScoreMode>;

export const yue2ScoreModeInfo: Record<Yue2ScoreMode, { label: string; body: string }> = {
  melody: { label: "Melody only", body: "Keeps the tune and lets YuE2 pick its own chords for the new style" },
  full: { label: "Melody and chords", body: "Keeps the original chords too, so the cover sounds closest to the source while still taking on your style" },
};

export const Yue2Arrangement = z.enum(["original", "rearranged"]);
export type Yue2Arrangement = z.infer<typeof Yue2Arrangement>;

export const yue2ArrangementInfo: Record<Yue2Arrangement, { label: string; body: string }> = {
  original: { label: "Keep arrangement", body: "Keeps the source's sections, tempo and key, so your lyrics come in where the original vocals do. Put a tempo like 140 BPM in your style to change the speed" },
  rearranged: { label: "Rearrange for style", body: "YuE2 writes the whole song itself from your style and lyrics, its own melody, tempo, key and sections, then sings it. The original's tune is not used, only your lyrics carry over" },
};

export const Yue2LyricFit = z.enum(["fit", "written"]);
export type Yue2LyricFit = z.infer<typeof Yue2LyricFit>;

export const yue2LyricFitInfo: Record<Yue2LyricFit, { label: string; body: string }> = {
  fit: { label: "Fit to sections", body: "Lays your lyric blocks over the sung sections of the score in order, one block per section. Best when your lyrics follow the original's structure block for block" },
  written: { label: "As written", body: "Sends your lyrics exactly as you typed them and lets YuE2 place the lines, like Suno does. Use it when the fit puts lines in the wrong sections" },
};

export const Yue2WriterProvider = z.enum(["anthropic", "openai", "gemini", "agent"]);
export type Yue2WriterProvider = z.infer<typeof Yue2WriterProvider>;
export const yue2WriterLabels: Record<Yue2WriterProvider, string> = { anthropic: "Claude", openai: "OpenAI", gemini: "Gemini", agent: "The score agent" };
export const Yue2WriterEffort = z.enum(["low", "medium", "high"]);
export type Yue2WriterEffort = z.infer<typeof Yue2WriterEffort>;

export const Yue2ScoreOrigin = z.enum(["planned", "supplied", "transcribed", "written", "none", "source"]);
export type Yue2ScoreOrigin = z.infer<typeof Yue2ScoreOrigin>;

export const Yue2PlanBody = z.object({
  style: z.string().trim().min(1, "Add a style description first").max(2000),
  lyrics: z.string().max(8000).default(""),
  instrumental: z.boolean().default(false),
  cot: z.enum(["full", "melody"]).default("full"),
  seed: z.number().int().optional(),
  engine: z.enum(["yue2", "flash"]).default("yue2"),
  duration: z.number().int().min(0).max(600).default(0),
  bpm: z.number().int().min(0).max(300).default(0),
  keyscale: z.string().max(32).default(""),
  timesignature: z.string().max(8).default(""),
});
export type Yue2PlanBody = z.infer<typeof Yue2PlanBody>;
export type Yue2PlanInput = z.input<typeof Yue2PlanBody>;

export const Yue2TranscribeBody = z.object({ mode: Yue2ScoreMode.default("melody"), force: z.boolean().default(false) });
export type Yue2TranscribeBody = z.infer<typeof Yue2TranscribeBody>;

export const Yue2TaskState = z.enum(["queued", "running", "done", "failed", "cancelled"]);
export type Yue2TaskState = z.infer<typeof Yue2TaskState>;

export const Yue2Task = z.object({
  id: z.string(),
  kind: z.enum(["plan", "transcribe"]),
  state: Yue2TaskState,
  detail: z.string().default(""),
  abc: z.string().default(""),
  error: z.string().default(""),
  songId: z.string().nullable().default(null),
  mode: Yue2ScoreMode.nullable().default(null),
});
export type Yue2Task = z.infer<typeof Yue2Task>;

export const Yue2SourceScore = z.object({
  songId: z.string(),
  mode: Yue2ScoreMode,
  abc: z.string(),
  hasMidi: z.boolean(),
  notes: z.number().int(),
  measures: z.number().int(),
  task: Yue2Task.nullable(),
});
export type Yue2SourceScore = z.infer<typeof Yue2SourceScore>;

export const Yue2SongScore = z.object({ abc: z.string(), origin: Yue2ScoreOrigin, cot: z.string(), sourceId: z.string().nullable() });
export type Yue2SongScore = z.infer<typeof Yue2SongScore>;


export const EngineJobState = z.enum(["queued", ...AceJobStatus.options]);
export type EngineJobState = z.infer<typeof EngineJobState>;

export const Yue2JobStatus = z.object({
  id: z.string().default(""),
  kind: z.string().default(""),
  status: EngineJobState,
  position: z.number().int().optional(),
  progress: z
    .object({
      stage: z.string().default(""),
      done: z.number().default(0),
      total: z.number().default(0),
      unit: z.string().default(""),
      rate: z.number().default(0),
      average: z.number().optional(),
      elapsed: z.number().default(0),
      eta: z.number().optional(),
      clip: z.number().optional(),
      clips: z.number().optional(),
    })
    .prefault({}),
  elapsed: z.number().default(0),
  stages: z.array(z.object({ stage: z.string(), done: z.number().default(0), unit: z.string().default(""), seconds: z.number().default(0), rate: z.number().default(0) })).default([]),
  abc: z.string().default(""),
  error: z.string().default(""),
  stream: z.object({ chunks: z.number().default(0), seconds: z.number().default(0) }).optional(),
  clips_done: z.number().default(0),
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
  max_batch: z.number().int().default(1),
});
export type Yue2Props = z.infer<typeof Yue2Props>;

export const yue2Qualities: ModelQuality[] = ["Q8_0", "BF16"];

export function yue2LmFile(quality: ModelQuality) {
  return ditFile("yue2", quality);
}

export const yue2Files = {
  vae: "yue2-vae-f16",
  vaeLegacy: "yue2-vae-legacy-f16",
  transcriber: "sheetsage2-f16",
  transcriberRefined: "sheetsage2-refined-f16",
  tokenizer: "yue2-audiotok-f16",
  tokenizerWannabe: "yue2-audiotok-wannabe-v3-f16",
  tokenizerFlash: "flash-audiotok-v1-f16",
  lyricsAligner: "lyrics-ctc-f16",
} as const;

export const Yue2Vae = z.enum(["standard", "legacy"]);
export type Yue2Vae = z.infer<typeof Yue2Vae>;

export const Yue2Tokenizer = z.enum(["wannabe", "v9"]);
export type Yue2Tokenizer = z.infer<typeof Yue2Tokenizer>;

// the picked tokenizer when its file is there, else whichever one is, "" when neither
export function yue2TokenizerFile(pick: Yue2Tokenizer, installed: { tokenizer?: boolean; tokenizerWannabe?: boolean }) {
  const wannabe = installed.tokenizerWannabe ? yue2Files.tokenizerWannabe : "";
  const v9 = installed.tokenizer ? yue2Files.tokenizer : "";
  return pick === "wannabe" ? wannabe || v9 : v9 || wannabe;
}

export const Yue2Transcriber = z.enum(["refined", "stock"]);
export type Yue2Transcriber = z.infer<typeof Yue2Transcriber>;

export function yue2TranscriberFile(pick: Yue2Transcriber, installed: { transcriber?: boolean; transcriberRefined?: boolean }) {
  const refined = installed.transcriberRefined ? yue2Files.transcriberRefined : "";
  const stock = installed.transcriber ? yue2Files.transcriber : "";
  return pick === "refined" ? refined || stock : stock || refined;
}

export const Yue2Backbone = z.enum(["stock", "ftw"]);
export type Yue2Backbone = z.infer<typeof Yue2Backbone>;
export const yue2BackboneFiles: Record<Exclude<Yue2Backbone, "stock">, string> = { ftw: "yue2-ftw-4.6b-q8_0" };

export const yue2Bytes: Record<string, number> = {
  "yue2-3b-q8_0": 3807465536,
  "yue2-3b-bf16": 7163809856,
  "yue2-vae-f16": 265381536,
  "yue2-vae-legacy-f16": 265381536,
  "sheetsage2-f16": 1357653312,
  "sheetsage2-refined-f16": 1417371584,
  "yue2-audiotok-f16": 1209265792,
  "yue2-audiotok-wannabe-v3-f16": 868580096,
  "flash-audiotok-v1-f16": 868580032,
  "lyrics-ctc-f16": 1167527776,
};

export const Yue2Status = z.object({
  state: EngineState,
  message: z.string().default(""),
  port: z.number().int(),
  device: z.string().default(""),
  installed: z.object({ engine: z.boolean(), lm: z.array(ModelQuality), vae: z.boolean(), vaeLegacy: z.boolean().default(false), ftw: z.boolean().default(false), transcriber: z.boolean(), transcriberRefined: z.boolean().default(false), tokenizer: z.boolean().default(false), tokenizerWannabe: z.boolean().default(false), tokenizerFlash: z.boolean().default(false), lyricsAligner: z.boolean().default(false) }),
  loaded: z.object({ lm: z.string().default(""), vae: z.boolean().default(false), transcriber: z.boolean().default(false) }).prefault({}),
});
export type Yue2Status = z.infer<typeof Yue2Status>;
