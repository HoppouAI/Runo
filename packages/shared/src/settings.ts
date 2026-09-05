import { z } from "zod";
import { GpuBackend, LmSize, ModelQuality, ModelTier } from "./engine";
import { Solver } from "./ace";
import { AssistProvider } from "./assist";
import { TranscribeProvider } from "./transcribe";

export const AdvancedOverrides = z.object({
  steps: z.number().int().min(0).max(200).default(0),
  guidance: z.number().min(0).max(15).default(0),
  shift: z.number().min(0).max(10).default(0),
  solver: Solver.default("euler"),
  seed: z.number().int().default(-1),
  lmTemperature: z.number().min(0).max(2).default(0),
  lmCfg: z.number().min(0).max(10).default(0),
  useCotCaption: z.boolean().default(true),
});
export type AdvancedOverrides = z.infer<typeof AdvancedOverrides>;

export const Settings = z.object({
  modelTier: ModelTier.default("fast"),
  lmSize: LmSize.default("1.7B"),
  modelQuality: ModelQuality.default("Q8_0"),
  lmQuality: ModelQuality.default("Q8_0"),
  backend: GpuBackend.default("auto"),
  clipsPerCreate: z.number().int().min(1).max(4).default(2),
  mp3Bitrate: z.number().int().min(96).max(320).default(192),
  keepLoaded: z.boolean().default(false),
  extendSeconds: z.number().int().min(5).max(300).default(60),
  vocalLanguage: z.string().max(8).default("en"),
  autoStartEngine: z.boolean().default(true),
  geminiApiKey: z.string().max(200).default(""),
  transcribeProvider: TranscribeProvider.default("auto"),
  whisperModel: z.string().max(64).default("large-v3-turbo"),
  enhanceProvider: AssistProvider.default("engine"),
  lyricsProvider: AssistProvider.default("engine"),
  localMode: z.enum(["managed", "external"]).default("managed"),
  assistModel: z.string().max(64).default(""),
  assistQuality: z.string().max(16).default(""),
  localEndpoint: z.string().max(300).default(""),
  localApiKey: z.string().max(200).default(""),
  localModel: z.string().max(200).default(""),
  advanced: AdvancedOverrides.prefault({}),
});
export type Settings = z.infer<typeof Settings>;
export type SettingsInput = z.input<typeof Settings>;

export const SettingsPatch = z.object({
  modelTier: ModelTier,
  lmSize: LmSize,
  modelQuality: ModelQuality,
  lmQuality: ModelQuality,
  backend: GpuBackend,
  clipsPerCreate: z.number().int().min(1).max(4),
  mp3Bitrate: z.number().int().min(96).max(320),
  keepLoaded: z.boolean(),
  extendSeconds: z.number().int().min(5).max(300),
  vocalLanguage: z.string().max(8),
  autoStartEngine: z.boolean(),
  geminiApiKey: z.string().max(200),
  transcribeProvider: TranscribeProvider,
  whisperModel: z.string().max(64),
  enhanceProvider: AssistProvider,
  lyricsProvider: AssistProvider,
  localMode: z.enum(["managed", "external"]),
  assistModel: z.string().max(64),
  assistQuality: z.string().max(16),
  localEndpoint: z.string().max(300),
  localApiKey: z.string().max(200),
  localModel: z.string().max(200),
  advanced: z
    .object({
      steps: z.number().int().min(0).max(200),
      guidance: z.number().min(0).max(15),
      shift: z.number().min(0).max(10),
      solver: Solver,
      seed: z.number().int(),
      lmTemperature: z.number().min(0).max(2),
      lmCfg: z.number().min(0).max(10),
      useCotCaption: z.boolean(),
    })
    .partial(),
}).partial();
export type SettingsPatch = z.infer<typeof SettingsPatch>;

export const defaultSettings: Settings = Settings.parse({});
