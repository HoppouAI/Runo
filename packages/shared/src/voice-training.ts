import { z } from "zod";
import { VoiceKind } from "./voice-models";

export const VoicePreset = z.enum(["quick", "balanced", "best"]);
export type VoicePreset = z.infer<typeof VoicePreset>;

export const voicePresetInfo: Record<VoicePreset, { label: string; steps: number; patience: number; body: string }> = {
  quick: { label: "Quick", steps: 1500, patience: 600, body: "Enough to hear if your recordings work" },
  balanced: { label: "Balanced", steps: 3000, patience: 1200, body: "Good for most voices" },
  best: { label: "Best", steps: 6000, patience: 2400, body: "Keeps going the longest" },
};

export const voiceTrainLimits = { sources: 100, clipMinutes: 60, totalMinutes: 180, minSeconds: 30, goodSeconds: 300, steps: 20000, waiting: 3 } as const;

export const rvcRates = [32000, 40000, 48000] as const;
export const defaultVoiceKind: VoiceKind = "rvc";
export const defaultPretrained = "original";
export const voiceBatch: Record<VoiceKind, number> = { hsvc: 6, rvc: 8 };

export type VoicePretrained = { key: string; name: string; rates: number[] };

export const rvcPretrained: (VoicePretrained & { body: string; note?: string })[] = [
  { key: "original", name: "Original", rates: [32000, 40000, 48000], body: "The one RVC itself comes with" },
  { key: "titan", name: "TITAN Medium", rates: [32000, 40000, 48000], body: "Trained further on 11 hours of clean speech", note: "That speech is for non commercial use" },
  { key: "ov2super", name: "Ov2Super", rates: [32000, 40000], body: "Made for small sets of recordings" },
];

export const rvcPretrainedFile = (key: string, rate: number) => `rvc/rvc-base-${key}-${rate / 1000}k.gguf`;

export const VoiceTrainSource = z.object({
  from: z.enum(["song", "clip"]),
  id: z.string().regex(/^[\w-]{1,64}$/),
  music: z.boolean().default(false),
});
export type VoiceTrainSource = z.infer<typeof VoiceTrainSource>;

export const VoiceTrainSettings = z.object({
  steps: z.number().int().min(0).max(voiceTrainLimits.steps).default(0),
  autoStop: z.boolean().default(true),
  batch: z.number().int().min(0).max(16).default(0),
  speed: z.number().min(0.25).max(3).default(1),
  seed: z.number().int().min(-1).max(2 ** 31 - 1).default(-1),
  leadOnly: z.boolean().default(false),
  dry: z.boolean().default(false),
  pretrained: z.string().regex(/^[\w-]{1,40}$/).default(defaultPretrained),
  rate: z.union([z.literal(0), z.literal(32000), z.literal(40000), z.literal(48000)]).default(0),
});
export type VoiceTrainSettings = z.infer<typeof VoiceTrainSettings>;
export const defaultVoiceTrainSettings: VoiceTrainSettings = VoiceTrainSettings.parse({});

export const VoiceTrainBase = z.object({
  voiceId: z.string().regex(/^[\w-]{1,64}$/),
  speaker: z.number().int().min(0).max(1000).default(0),
  recordingsOf: z.string().regex(/^[\w-]{1,64}$/).nullable().default(null),
});
export type VoiceTrainBase = z.infer<typeof VoiceTrainBase>;

export const VoiceTrainRequest = z
  .object({
    name: z.string().trim().min(1).max(80),
    kind: VoiceKind.optional(),
    preset: VoicePreset.default("balanced"),
    base: VoiceTrainBase.nullable().default(null),
    sources: z.array(VoiceTrainSource).max(voiceTrainLimits.sources),
    settings: VoiceTrainSettings.prefault({}),
  })
  .refine((r) => r.sources.length > 0 || !!r.base?.recordingsOf, "Add at least one recording")
  .transform((r) => ({ ...r, kind: r.kind ?? (r.base ? "hsvc" : defaultVoiceKind) }));
export type VoiceTrainRequest = z.input<typeof VoiceTrainRequest>;

export const VoiceTrainClip = z.object({ id: z.string(), name: z.string(), seconds: z.number() });
export type VoiceTrainClip = z.infer<typeof VoiceTrainClip>;

export const VoiceTrainStatus = z.enum(["waiting", "vocals", "preparing", "training", "saving", "done", "stopped", "failed"]);
export type VoiceTrainStatus = z.infer<typeof VoiceTrainStatus>;
export const voiceTrainActive: readonly VoiceTrainStatus[] = ["waiting", "vocals", "preparing", "training", "saving"];

export const VoiceTrainPoint = z.object({ step: z.number(), raw: z.number(), score: z.number(), verdict: z.enum(["", "improving", "flat", "worse"]).catch("").default("") });
export type VoiceTrainPoint = z.infer<typeof VoiceTrainPoint>;

export const VoiceTraining = z.object({
  id: z.string(),
  name: z.string(),
  kind: VoiceKind.default("hsvc"),
  pretrained: z.string().default(""),
  rate: z.number().default(0),
  patience: z.number().default(0),
  preset: VoicePreset,
  status: VoiceTrainStatus,
  message: z.string().default(""),
  percent: z.number().default(0),
  secondsLeft: z.number().nullable().default(null),
  step: z.number().default(0),
  steps: z.number().default(0),
  sources: z.number().default(0),
  audioSeconds: z.number().default(0),
  warnings: z.array(z.string()).default([]),
  points: z.array(VoiceTrainPoint).default([]),
  keptStep: z.number().default(0),
  early: z.boolean().default(false),
  autoStop: z.boolean().default(true),
  reason: z.string().default(""),
  gainStep: z.number().default(0),
  epoch: z.number().default(0),
  stepMs: z.number().default(0),
  memoryMb: z.number().default(0),
  cardMb: z.number().default(0),
  card: z.string().default(""),
  seconds: z.number().default(0),
  stopping: z.boolean().default(false),
  canResume: z.boolean().default(false),
  voiceId: z.string().nullable().default(null),
  baseId: z.string().nullable().default(null),
  baseName: z.string().default(""),
  startScore: z.number().nullable().default(null),
  recordings: z.boolean().default(false),
  serverId: z.string().default(""),
  where: z.string().default(""),
  createdAt: z.string(),
});
export type VoiceTraining = z.infer<typeof VoiceTraining>;

export const VoiceTrainerState = z.enum(["ready", "missing", "installing", "unavailable"]);
export type VoiceTrainerState = z.infer<typeof VoiceTrainerState>;

export type VoiceTrainerCard = { index: number; name: string; totalMb: number; supported: boolean; enough: boolean };

export type VoiceTrainerStatus = {
  state: VoiceTrainerState;
  problem: string;
  step: string;
  percent: number;
  cards: VoiceTrainerCard[];
  gigabytes: number;
  outdated: boolean;
  rvc: boolean;
  pretrained: VoicePretrained[];
};

export type VoiceTrainingList = { trainings: VoiceTraining[]; trainer: VoiceTrainerState; further: boolean; rvc: boolean; pretrained: VoicePretrained[] };

export const VoiceTrainingServer = z.object({
  card: z.number().int().min(-1).max(63).default(-1),
  ignoreMinMemory: z.boolean().default(false),
  besideSongs: z.boolean().default(false),
});
export type VoiceTrainingServer = z.infer<typeof VoiceTrainingServer>;
