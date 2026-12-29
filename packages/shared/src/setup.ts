import { z } from "zod";
import { DownloadItem, EngineState, GpuBackend, LmSize, ModelEngine, ModelQuality, ModelTier, QualityOption } from "./engine";
import { FlashLmPrecision } from "./flash";
import { StemPack, stemPacks } from "./stems";

export const yue2SetupModels = ["3b", "ftw"] as const;
export const Yue2SetupModel = z.enum(yue2SetupModels);
export type Yue2SetupModel = z.infer<typeof Yue2SetupModel>;

export const SetupPlan = z.object({
  backend: GpuBackend,
  engines: z.array(ModelEngine).min(1),
  primary: ModelEngine,
  tiers: z.array(ModelTier).default([]),
  lm: LmSize.default("1.7B"),
  modelQuality: ModelQuality.default("Q8_0"),
  lmQuality: ModelQuality.default("Q8_0"),
  yue2Model: Yue2SetupModel.default("3b"),
  flashBits: FlashLmPrecision.default("8"),
  flashYue2Render: z.boolean().optional(),
  stems: z.array(StemPack).max(stemPacks.length).default([]),
  preload: z.array(ModelEngine).max(3).optional(),
});
export type SetupPlan = z.infer<typeof SetupPlan>;
export type SetupPlanInput = z.input<typeof SetupPlan>;

export const SetupState = z.object({
  engineInstalled: z.boolean(),
  ready: z.record(ModelEngine, z.boolean()),
  coreModelsInstalled: z.boolean(),
  installedTiers: z.array(ModelTier),
  installedLm: z.array(LmSize),
  lyricsAligner: z.boolean().default(false),
  downloads: z.array(DownloadItem),
  downloading: z.boolean(),
  qualityOptions: z.object({
    dit: z.record(z.string(), z.array(QualityOption)),
    lm: z.record(z.string(), z.array(QualityOption)),
  }),
  installedQualities: z.record(z.string(), z.array(ModelQuality)),
  packGb: z.object({
    engine: z.number(),
    yue2: z.record(Yue2SetupModel, z.number()),
    flash: z.record(FlashLmPrecision, z.number()),
    stems: z.record(StemPack, z.number()),
    stemsShared: z.number(),
  }),
});
export type SetupState = z.infer<typeof SetupState>;

export const RunoStatus = z.object({
  state: EngineState,
  message: z.string(),
  port: z.number().int(),
  backend: GpuBackend,
  engines: z.array(z.object({ name: ModelEngine, label: z.string(), state: EngineState, message: z.string() })),
  device: z.object({ name: z.string(), usedMb: z.number(), totalMb: z.number() }).nullable().default(null),
  version: z.string().default(""),
});
export type RunoStatus = z.infer<typeof RunoStatus>;

export const EngineDevice = z.object({ name: z.string(), description: z.string(), totalMb: z.number() });
export type EngineDevice = z.infer<typeof EngineDevice>;
