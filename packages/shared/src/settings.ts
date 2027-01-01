import { z } from "zod";
import { GpuBackend, LmSize, ModelEngine, ModelQuality, ModelTier } from "./engine";
import { DcwMode, Solver, timestepsPattern } from "./ace";
import { AssistProvider } from "./assist";
import { GeminiModelId, geminiTranscribeDefaults, geminiTranscribeMax, QwenAsrModel, TranscribeProvider } from "./transcribe";
import { CaptionProvider } from "./research";
import { Yue2Backbone, Yue2Cot, Yue2Solver, Yue2Tokenizer, Yue2Transcriber, Yue2Vae, Yue2WriterEffort, Yue2WriterProvider } from "./yue2";
import { maxServers, ServerLink } from "./servers";
import { FissionSize, Separator, SizeQualities, StemSettings } from "./stems";
import { VoiceTrainingServer } from "./voice-training";
import { FlashDehiss, FlashLmModel, FlashLmPrecision, FlashLoopDepth, FlashReferenceHide, FlashReferencePart, FlashReferenceSeconds, FlashRenderHears, FlashSampler, FlashSettings } from "./flash";

export const Yue2Settings = z.object({
  cot: Yue2Cot.default("full"),
  steps: z.number().int().min(4).max(64).default(16),
  solver: Yue2Solver.default("midpoint"),
  kvQ8: z.boolean().default(false),
  parallel: z.boolean().default(false),
  batch: z.boolean().default(true),
  referenceClip: z.boolean().default(true),
  dualGuidance: z.boolean().default(false),
  vae: Yue2Vae.default("standard"),
  tokenizer: Yue2Tokenizer.default("wannabe"),
  transcriber: Yue2Transcriber.default("refined"),
  backbone: Yue2Backbone.default("stock"),
  writer: z.boolean().default(false),
  writerProvider: Yue2WriterProvider.default("anthropic"),
  writerEffort: Yue2WriterEffort.default("medium"),
});
export type Yue2Settings = z.infer<typeof Yue2Settings>;

const CustomTimesteps = z.string().max(400).refine((v) => !v.trim() || timestepsPattern.test(v), "Write the schedule as numbers separated by commas, like 0.97, 0.76, 0.5, 0.28, 0");

export const AdvancedOverrides = z.object({
  steps: z.number().int().min(0).max(200).default(0),
  guidance: z.number().min(0).max(15).default(0),
  shift: z.number().min(0).max(10).default(0),
  solver: Solver.default("euler"),
  seed: z.number().int().default(-1),
  lmTemperature: z.number().min(0).max(2).default(0),
  lmCfg: z.number().min(0).max(10).default(0),
  useCotCaption: z.boolean().default(true),
  coverKey: z.boolean().default(false),
  coverTempo: z.boolean().default(false),
  dcwMode: DcwMode.default("off"),
  dcwScaler: z.number().min(0).max(1).default(0.1),
  dcwHighScaler: z.number().min(0).max(1).default(0.1),
  customTimesteps: CustomTimesteps.default(""),
  latentShift: z.number().min(-2).max(2).default(0),
  latentRescale: z.number().min(0.25).max(2).default(1),
});
export type AdvancedOverrides = z.infer<typeof AdvancedOverrides>;

export const decodeTiles = [0, 1024, 512, 256] as const;
export type DecodeTile = (typeof decodeTiles)[number];
export const DecodeTile = z.union([z.literal(0), z.literal(1024), z.literal(512), z.literal(256)]);

export const ModelMemory = z.enum(["unload", "fit", "all"]);
export type ModelMemory = z.infer<typeof ModelMemory>;

export const idleUnloads = [0, 2, 5, 15, 30] as const;
export type IdleUnload = (typeof idleUnloads)[number];
export const IdleUnload = z.union([z.literal(0), z.literal(2), z.literal(5), z.literal(15), z.literal(30)]);

export const PickerModel = z.object({
  off: z.boolean().default(false),
  name: z.string().max(60).default(""),
  blurb: z.string().max(200).default(""),
});
export type PickerModel = z.infer<typeof PickerModel>;

export const UploadAnalysis = z.enum(["ask", "full", "skip"]);
export type UploadAnalysis = z.infer<typeof UploadAnalysis>;

export const PreloadEngines = z.array(ModelEngine).max(3).transform((list) => [...new Set(list)]);
export type PreloadEngines = z.infer<typeof PreloadEngines>;

export const Settings = z.object({
  modelTier: ModelTier.default("fast"),
  lmSize: LmSize.default("1.7B"),
  modelQuality: ModelQuality.default("Q8_0"),
  lmQuality: ModelQuality.default("Q8_0"),
  customLm: z.string().max(260).default(""),
  vaeModel: z.string().max(200).default(""),
  customModel: z.string().max(260).default(""),
  discordClientId: z.string().max(40).default(""),
  discordClientSecret: z.string().max(200).default(""),
  publicUrl: z.string().max(300).default(""),
  loginName: z.string().max(60).default(""),
  siteIcon: z.string().max(40).default(""),
  loginRequired: z.boolean().default(false),
  approveNewUsers: z.boolean().default(true),
  maxQueuedPerUser: z.number().int().min(0).max(50).default(3),
  inviteSongCap: z.number().int().min(0).max(1000).default(500),
  connectorOn: z.boolean().default(true),
  uploadAnalysis: UploadAnalysis.default("ask"),
  normalizeUploads: z.boolean().default(false),
  playerVisualizer: z.boolean().default(false),
  backend: GpuBackend.default("auto"),
  mainGpu: z.string().max(40).default(""),
  helperGpu: z.string().max(40).default(""),
  decodeTile: DecodeTile.default(0),
  clipsPerCreate: z.number().int().min(1).max(8).default(2),
  mp3Bitrate: z.number().int().min(96).max(320).default(320),
  modelMemory: ModelMemory.default("fit"),
  idleUnload: IdleUnload.default(0),
  preload: PreloadEngines.default(["ace"]),
  extendSeconds: z.number().int().min(5).max(300).default(60),
  vocalLanguage: z.string().max(8).default("en"),
  autoStartEngine: z.boolean().default(true),
  ditBatch: z.boolean().default(true),
  servers: z.array(ServerLink).max(maxServers).default([]),
  localSongs: z.boolean().default(true),
  offloadServeKey: z.string().max(200).default(""),
  maintenance: z.boolean().default(false),
  maintenanceMessage: z.string().max(300).default(""),
  geminiApiKey: z.string().max(200).default(""),
  geminiTranscribeModels: z.array(z.string().max(80)).default(geminiTranscribeDefaults),
  transcribeProvider: TranscribeProvider.default("auto"),
  captionProvider: CaptionProvider.default("engine"),
  geminiOnlyImports: z.boolean().default(false),
  lyricsSearch: z.boolean().default(false),
  searxngUrl: z.string().max(300).default(""),
  lyricsSearchSources: z.number().int().min(1).max(5).default(3),
  qwenAsrModel: QwenAsrModel.default("large"),
  whisperModel: z.string().max(64).default("large-v3-turbo"),
  enhanceProvider: AssistProvider.default("engine"),
  lyricsProvider: AssistProvider.default("engine"),
  whisperMode: z.enum(["managed", "server"]).default("managed"),
  whisperEndpoint: z.string().max(300).default(""),
  whisperApiKey: z.string().max(200).default(""),
  whisperServerModel: z.string().max(200).default(""),
  openaiMode: z.enum(["official", "custom"]).default("official"),
  openaiApiKey: z.string().max(200).default(""),
  openaiEndpoint: z.string().max(300).default(""),
  openaiModel: z.string().max(200).default("gpt-4o-mini"),
  openaiTranscribeModel: z.string().max(200).default("whisper-1"),
  anthropicApiKey: z.string().max(300).default(""),
  anthropicModel: z.string().max(200).default("claude-opus-5-5"),
  agentEndpoint: z.string().max(300).default(""),
  agentApiKey: z.string().max(200).default(""),
  agentModel: z.string().max(200).default(""),
  assistModel: z.string().max(64).default(""),
  assistQuality: z.string().max(16).default(""),
  fastStudio: z.boolean().default(false),
  pickerModels: z.record(z.string().max(300), PickerModel).default({}),
  advanced: AdvancedOverrides.prefault({}),
  yue2: Yue2Settings.prefault({}),
  flash: FlashSettings.prefault({}),
  stems: StemSettings.prefault({}),
  voiceTraining: VoiceTrainingServer.prefault({}),
});
export type Settings = z.infer<typeof Settings>;
export type SettingsInput = z.input<typeof Settings>;

export const SettingsPatch = z.object({
  modelTier: ModelTier,
  lmSize: LmSize,
  modelQuality: ModelQuality,
  lmQuality: ModelQuality,
  customLm: z.string().max(260),
  vaeModel: z.string().max(200),
  customModel: z.string().max(260),
  discordClientId: z.string().max(40),
  discordClientSecret: z.string().max(200),
  publicUrl: z.string().max(300),
  loginName: z.string().max(60),
  loginRequired: z.boolean(),
  approveNewUsers: z.boolean(),
  maxQueuedPerUser: z.number().int().min(0).max(50),
  inviteSongCap: z.number().int().min(0).max(1000),
  connectorOn: z.boolean(),
  uploadAnalysis: UploadAnalysis,
  normalizeUploads: z.boolean(),
  playerVisualizer: z.boolean(),
  backend: GpuBackend,
  mainGpu: z.string().max(40),
  helperGpu: z.string().max(40),
  decodeTile: DecodeTile,
  clipsPerCreate: z.number().int().min(1).max(8),
  mp3Bitrate: z.number().int().min(96).max(320),
  modelMemory: ModelMemory,
  idleUnload: IdleUnload,
  preload: PreloadEngines,
  extendSeconds: z.number().int().min(5).max(300),
  vocalLanguage: z.string().max(8),
  autoStartEngine: z.boolean(),
  ditBatch: z.boolean(),
  servers: z.array(ServerLink).max(maxServers),
  localSongs: z.boolean(),
  offloadServeKey: z.string().max(200),
  maintenance: z.boolean(),
  maintenanceMessage: z.string().max(300),
  geminiApiKey: z.string().max(200),
  geminiTranscribeModels: z.array(GeminiModelId).min(1).max(geminiTranscribeMax),
  transcribeProvider: TranscribeProvider,
  captionProvider: CaptionProvider,
  geminiOnlyImports: z.boolean(),
  lyricsSearch: z.boolean(),
  searxngUrl: z.string().max(300),
  lyricsSearchSources: z.number().int().min(1).max(5),
  qwenAsrModel: QwenAsrModel,
  whisperModel: z.string().max(64),
  enhanceProvider: AssistProvider,
  lyricsProvider: AssistProvider,
  whisperMode: z.enum(["managed", "server"]),
  whisperEndpoint: z.string().max(300),
  whisperApiKey: z.string().max(200),
  whisperServerModel: z.string().max(200),
  openaiMode: z.enum(["official", "custom"]),
  openaiApiKey: z.string().max(200),
  openaiEndpoint: z.string().max(300),
  openaiModel: z.string().max(200),
  openaiTranscribeModel: z.string().max(200),
  anthropicApiKey: z.string().max(300),
  anthropicModel: z.string().max(200),
  agentEndpoint: z.string().max(300),
  agentApiKey: z.string().max(200),
  agentModel: z.string().max(200),
  assistModel: z.string().max(64),
  assistQuality: z.string().max(16),
  fastStudio: z.boolean(),
  pickerModels: z.record(z.string().max(300), z.object({ off: z.boolean(), name: z.string().max(60).default(""), blurb: z.string().max(200) })),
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
      coverKey: z.boolean(),
      coverTempo: z.boolean(),
      dcwMode: DcwMode,
      dcwScaler: z.number().min(0).max(1),
      dcwHighScaler: z.number().min(0).max(1),
      customTimesteps: CustomTimesteps,
      latentShift: z.number().min(-2).max(2),
      latentRescale: z.number().min(0.25).max(2),
    })
    .partial(),
  yue2: z
    .object({
      cot: Yue2Cot,
      steps: z.number().int().min(4).max(64),
      solver: Yue2Solver,
      kvQ8: z.boolean(),
      parallel: z.boolean(),
      batch: z.boolean(),
      referenceClip: z.boolean(),
      dualGuidance: z.boolean(),
      vae: Yue2Vae,
      tokenizer: Yue2Tokenizer,
      transcriber: Yue2Transcriber,
      backbone: Yue2Backbone,
      writer: z.boolean(),
      writerProvider: Yue2WriterProvider,
      writerEffort: Yue2WriterEffort,
    })
    .partial(),
  flash: z.object({ bits: FlashLmPrecision, model: FlashLmModel, loops: FlashLoopDepth, drafter: z.boolean(), sampler: FlashSampler, score: z.boolean(), audioInfluence: z.boolean(), voicePick: z.boolean(), referenceVocals: z.boolean(), referenceSeconds: FlashReferenceSeconds, referencePart: FlashReferencePart, referenceHide: FlashReferenceHide, coverLora: z.boolean(), audiotok: z.boolean(), yue2Render: z.boolean(), renderReference: z.boolean(), renderHears: FlashRenderHears, dehiss: FlashDehiss }).partial(),
  stems: z.object({ separator: Separator, size: FissionSize, quality: SizeQualities, fast: z.boolean(), stream: z.boolean(), reverb: Separator }).partial(),
  voiceTraining: z.object({ card: z.number().int().min(-1).max(63), ignoreMinMemory: z.boolean(), besideSongs: z.boolean() }).partial(),
}).partial();
export type SettingsPatch = z.infer<typeof SettingsPatch>;

export const defaultSettings: Settings = Settings.parse({});

export const userPrefKeys = ["modelTier", "customModel", "clipsPerCreate", "extendSeconds", "vocalLanguage", "mp3Bitrate", "uploadAnalysis", "normalizeUploads", "playerVisualizer"] as const;
export const userAdvancedKeys = ["seed", "useCotCaption", "coverKey", "coverTempo"] as const;
export const userYue2Keys = ["cot"] as const;
export const secretSettingKeys = ["geminiApiKey", "openaiApiKey", "anthropicApiKey", "agentApiKey", "whisperApiKey", "discordClientSecret", "offloadServeKey"] as const;
export const maskedSecret = "********";

export function isUserPrefKey(key: string) {
  return (userPrefKeys as readonly string[]).includes(key);
}
