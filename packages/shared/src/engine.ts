import { z } from "zod";

export const modelTiers = ["fast", "quality", "xl-fast", "xl-blend", "xl-quality", "studio", "xl-studio"] as const;
export const ModelTier = z.enum(modelTiers);
export type ModelTier = z.infer<typeof ModelTier>;

export const lmSizes = ["0.6B", "1.7B", "4B"] as const;
export const LmSize = z.enum(lmSizes);
export type LmSize = z.infer<typeof LmSize>;

export const gpuBackends = ["auto", "cuda", "vulkan", "cpu"] as const;
export const GpuBackend = z.enum(gpuBackends);
export type GpuBackend = z.infer<typeof GpuBackend>;

export type TierInfo = {
  tier: ModelTier;
  label: string;
  blurb: string;
  dit: string;
  steps: number;
  turbo: boolean;
  stems: boolean;
  sizeGb: number;
};

export const tierInfo: Record<ModelTier, TierInfo> = {
  fast: {
    tier: "fast",
    label: "Fast",
    blurb: "8 step turbo model, a full song in seconds",
    dit: "acestep-v15-turbo-Q8_0",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 2.4,
  },
  quality: {
    tier: "quality",
    label: "Quality",
    blurb: "50 step model, cleaner mixes and vocals",
    dit: "acestep-v15-sft-Q8_0",
    steps: 50,
    turbo: false,
    stems: false,
    sizeGb: 2.4,
  },
  "xl-fast": {
    tier: "xl-fast",
    label: "XL Fast",
    blurb: "4B turbo model, richer sound, needs more VRAM",
    dit: "acestep-v15-xl-turbo-Q8_0",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
  },
  "xl-blend": {
    tier: "xl-blend",
    label: "XL Blend",
    blurb: "Community merge of XL Fast and XL Quality, 8 steps with more detail",
    dit: "acestep-v15-xl-sftturbo50-Q8_0",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
  },
  "xl-quality": {
    tier: "xl-quality",
    label: "XL Quality",
    blurb: "4B 50 step model, best audio quality",
    dit: "acestep-v15-xl-sft-Q8_0",
    steps: 50,
    turbo: false,
    stems: false,
    sizeGb: 4.9,
  },
  studio: {
    tier: "studio",
    label: "Studio",
    blurb: "Base model that powers stems and layering",
    dit: "acestep-v15-base-Q8_0",
    steps: 50,
    turbo: false,
    stems: true,
    sizeGb: 2.4,
  },
  "xl-studio": {
    tier: "xl-studio",
    label: "XL Studio",
    blurb: "4B base model, follows covers closest and powers stems, slowest",
    dit: "acestep-v15-xl-base-Q8_0",
    steps: 50,
    turbo: false,
    stems: true,
    sizeGb: 4.9,
  },
};

export const lmFile: Record<LmSize, string> = {
  "0.6B": "acestep-5Hz-lm-0.6B-Q8_0",
  "1.7B": "acestep-5Hz-lm-1.7B-Q8_0",
  "4B": "acestep-5Hz-lm-4B-Q8_0",
};

export const coverRanges = {
  context: { min: 0.35, span: 0.55 },
  noise: { min: 0.1, span: 0.15 },
};

export const embeddingFile = "Qwen3-Embedding-0.6B-Q8_0";
export const vaeFile = "vae-BF16";

export const EngineState = z.enum(["missing", "stopped", "starting", "ready", "busy", "error"]);
export type EngineState = z.infer<typeof EngineState>;

export const EngineStatus = z.object({
  state: EngineState,
  message: z.string().default(""),
  port: z.number().int(),
  backend: GpuBackend,
  models: z.object({
    lm: z.array(z.string()),
    embedding: z.array(z.string()),
    dit: z.array(z.string()),
    vae: z.array(z.string()),
  }),
  adapters: z.array(z.string()),
  installedTiers: z.array(ModelTier),
  installedLm: z.array(LmSize),
});
export type EngineStatus = z.infer<typeof EngineStatus>;

export const DownloadItem = z.object({
  id: z.string(),
  label: z.string(),
  url: z.string(),
  dest: z.string(),
  bytes: z.number().default(0),
  received: z.number().default(0),
  state: z.enum(["pending", "downloading", "done", "error", "skipped"]).default("pending"),
  error: z.string().default(""),
});
export type DownloadItem = z.infer<typeof DownloadItem>;

export const SetupPlan = z.object({
  backend: GpuBackend,
  tiers: z.array(ModelTier).min(1),
  lm: LmSize,
});
export type SetupPlan = z.infer<typeof SetupPlan>;

export const SetupState = z.object({
  engineInstalled: z.boolean(),
  coreModelsInstalled: z.boolean(),
  installedTiers: z.array(ModelTier),
  installedLm: z.array(LmSize),
  embeddingInstalled: z.boolean(),
  vaeInstalled: z.boolean(),
  downloads: z.array(DownloadItem),
  downloading: z.boolean(),
});
export type SetupState = z.infer<typeof SetupState>;
