import { z } from "zod";

export const modelTiers = ["fast", "quality", "xl-fast", "hoppouai-fast", "xl-blend", "hoppouai", "hoppouai-v2", "xl-quality", "studio", "xl-studio", "turbo-studio", "yue2", "flash"] as const;
export const ModelTier = z.enum(modelTiers);
export type ModelTier = z.infer<typeof ModelTier>;

export const modelEngines = ["ace", "yue2", "flash"] as const;
export const ModelEngine = z.enum(modelEngines);
export type ModelEngine = z.infer<typeof ModelEngine>;

export const lmSizes = ["0.6B", "1.7B", "4B"] as const;
export const LmSize = z.enum(lmSizes);
export type LmSize = z.infer<typeof LmSize>;

export const modelQualities = ["Q4_K_M", "Q5_K_M", "Q6_K", "Q8_0", "BF16"] as const;
export const ModelQuality = z.enum(modelQualities);
export type ModelQuality = z.infer<typeof ModelQuality>;

export const gpuBackends = ["auto", "cuda", "vulkan", "cpu"] as const;
export const GpuBackend = z.enum(gpuBackends);
export type GpuBackend = z.infer<typeof GpuBackend>;

export type TierInfo = {
  tier: ModelTier;
  label: string;
  blurb: string;
  dit: string;
  engine: ModelEngine;
  family: "2b" | "xl" | "flash" | "none";
  steps: number;
  turbo: boolean;
  stems: boolean;
  sizeGb: number;
  merge?: boolean;
};

export const tierInfo: Record<ModelTier, TierInfo> = {
  fast: {
    tier: "fast",
    label: "Fast",
    blurb: "8 step turbo model, a full song in seconds",
    dit: "acestep-v15-turbo",
    engine: "ace",
    family: "2b",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 2.4,
  },
  quality: {
    tier: "quality",
    label: "Quality",
    blurb: "50 step model, cleaner mixes and vocals",
    dit: "acestep-v15-sft",
    engine: "ace",
    family: "2b",
    steps: 50,
    turbo: false,
    stems: false,
    sizeGb: 2.4,
  },
  "xl-fast": {
    tier: "xl-fast",
    label: "XL Fast",
    blurb: "4B turbo model, richer sound, needs more VRAM",
    dit: "acestep-v15-xl-turbo",
    engine: "ace",
    family: "xl",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
  },
  "hoppouai-fast": {
    tier: "hoppouai-fast",
    label: "HoppouAI Fast V1",
    blurb: "XL Fast with the HoppouAI LoRA baked in, 8 steps",
    dit: "acestep-v15-xl-hoppouai-fast-v1",
    engine: "ace",
    family: "xl",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
    merge: true,
  },
  "xl-blend": {
    tier: "xl-blend",
    label: "XL Blend",
    blurb: "Community merge of XL Fast and XL Quality, 8 steps with more detail",
    dit: "acestep-v15-xl-sftturbo50",
    engine: "ace",
    family: "xl",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
  },
  hoppouai: {
    tier: "hoppouai",
    label: "HoppouAI V1",
    blurb: "XL Blend with the HoppouAI LoRA baked in, 8 steps",
    dit: "acestep-v15-xl-hoppouai-v1",
    engine: "ace",
    family: "xl",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
    merge: true,
  },
  "hoppouai-v2": {
    tier: "hoppouai-v2",
    label: "HoppouAI V2",
    blurb: "HoppouAI V1 rebalanced layer by layer, cleaner sound and covers that follow the new style more, 8 steps",
    dit: "acestep-v15-xl-hoppouai-v2",
    engine: "ace",
    family: "xl",
    steps: 8,
    turbo: true,
    stems: false,
    sizeGb: 4.9,
    merge: true,
  },
  "xl-quality": {
    tier: "xl-quality",
    label: "XL Quality",
    blurb: "4B 50 step model, best audio quality",
    dit: "acestep-v15-xl-sft",
    engine: "ace",
    family: "xl",
    steps: 50,
    turbo: false,
    stems: false,
    sizeGb: 4.9,
  },
  studio: {
    tier: "studio",
    label: "Studio",
    blurb: "Base model that powers stems and layering",
    dit: "acestep-v15-base",
    engine: "ace",
    family: "2b",
    steps: 50,
    turbo: false,
    stems: true,
    sizeGb: 2.4,
  },
  "xl-studio": {
    tier: "xl-studio",
    label: "XL Studio",
    blurb: "4B base model, follows covers closest and powers stems, slowest",
    dit: "acestep-v15-xl-base",
    engine: "ace",
    family: "xl",
    steps: 50,
    turbo: false,
    stems: true,
    sizeGb: 4.9,
  },
  "turbo-studio": {
    tier: "turbo-studio",
    label: "Turbo Studio",
    blurb: "XL Studio merged with XL Quality and XL Fast, adds parts and does covers in 8 steps, cannot extract stems",
    dit: "acestep-v15-xl-turbostudio",
    engine: "ace",
    family: "xl",
    steps: 8,
    turbo: true,
    stems: true,
    sizeGb: 4.9,
    merge: true,
  },
  yue2: {
    tier: "yue2",
    label: "YuE2",
    blurb: "3B song model that writes a score first, covers re-sing the melody",
    dit: "yue2-3b",
    engine: "yue2",
    family: "none",
    steps: 16,
    turbo: false,
    stems: false,
    sizeGb: 3.8,
  },
  flash: {
    tier: "flash",
    label: "ACE Music Flash",
    blurb: "Plans the song, writes a score, then the music, covers follow the source melody",
    dit: "flash",
    engine: "flash",
    family: "flash",
    steps: 16,
    turbo: false,
    stems: false,
    sizeGb: 12,
  },
};

export const aceTiers = modelTiers.filter((tier) => tierInfo[tier].engine === "ace");

const enginePriority: Record<TierInfo["engine"], number> = { flash: 0, ace: 1, yue2: 2 };
export const byEnginePriority = (tiers: readonly ModelTier[]) => [...tiers].sort((a, b) => enginePriority[tierInfo[a].engine] - enginePriority[tierInfo[b].engine]);

export const ditQualities: Record<ModelTier, ModelQuality[]> = {
  fast: [...modelQualities],
  quality: [...modelQualities],
  "xl-fast": [...modelQualities],
  "xl-blend": [...modelQualities],
  hoppouai: ["Q8_0"],
  "hoppouai-v2": ["Q8_0"],
  "hoppouai-fast": ["Q8_0"],
  "xl-quality": [...modelQualities],
  studio: [...modelQualities],
  "xl-studio": [...modelQualities],
  "turbo-studio": ["Q8_0"],
  yue2: ["Q8_0", "BF16"],
  flash: ["BF16"],
};

export const lmQualities: Record<LmSize, ModelQuality[]> = {
  "0.6B": ["Q8_0", "BF16"],
  "1.7B": ["Q8_0", "BF16"],
  "4B": ["Q5_K_M", "Q6_K", "Q8_0", "BF16"],
};

export const embeddingQualities: ModelQuality[] = ["Q8_0", "BF16"];

function qualityRank(quality: ModelQuality) {
  return modelQualities.indexOf(quality);
}

export function resolveQuality(available: readonly ModelQuality[], wanted: ModelQuality): ModelQuality {
  if (available.includes(wanted)) return wanted;
  const sorted = available.slice().sort((a, b) => qualityRank(a) - qualityRank(b));
  const lower = sorted.filter((q) => qualityRank(q) <= qualityRank(wanted));
  return (lower.length > 0 ? lower[lower.length - 1] : sorted[0]) ?? wanted;
}

export function ditFile(tier: ModelTier, quality: ModelQuality) {
  const resolved = resolveQuality(ditQualities[tier], quality);
  return `${tierInfo[tier].dit}-${tierInfo[tier].engine === "yue2" ? resolved.toLowerCase() : resolved}`;
}

export function lmFileFor(size: LmSize, quality: ModelQuality) {
  return `acestep-5Hz-lm-${size}-${resolveQuality(lmQualities[size], quality)}`;
}

export function embeddingFileFor(quality: ModelQuality) {
  return `Qwen3-Embedding-0.6B-${resolveQuality(embeddingQualities, quality)}`;
}

export const coverRanges = {
  context: { min: 0.35, span: 0.55 },
  noise: { min: 0.1, span: 0.15 },
};

export const maxCoverSteps = 32;

export const maxModeFactor = 2;

export const fastStudioSteps = 16;

export const vaeFile = "vae-BF16";

export const EngineState = z.enum(["missing", "stopped", "starting", "ready", "busy", "error"]);
export type EngineState = z.infer<typeof EngineState>;

export const EngineFeatures = z.object({
  flowEdit: z.boolean(),
  vramBudget: z.boolean(),
  remake: z.boolean().default(false),
  remakeOrder: z.boolean().default(false),
  remakeListen: z.boolean().default(false),
  lmRemix: z.boolean().default(false),
  idleUnload: z.boolean().default(false),
  lmBatch: z.boolean().default(false),
  prewarm: z.boolean().default(false),
  stemFission: z.boolean().default(false),
  voice: z.boolean().default(false),
  voicePitch: z.boolean().default(false),
  rvc: z.boolean().default(false),
  deecho: z.boolean().default(false),
});
export type EngineFeatures = z.infer<typeof EngineFeatures>;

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
  stemsReady: z.boolean().default(false),
  fissionReady: z.object({ small: z.boolean(), large: z.boolean(), dereverb: z.boolean() }).default({ small: false, large: false, dereverb: false }),
  dereverbReady: z.boolean().default(false),
  uvrReverbReady: z.boolean().default(false),
  echoReady: z.boolean().default(false),
  effectsReady: z.boolean().default(false),
  features: EngineFeatures.default({ flowEdit: false, vramBudget: false, remake: false, remakeOrder: false, remakeListen: false, lmRemix: false, idleUnload: false, lmBatch: false, prewarm: false, stemFission: false, voice: false, voicePitch: false, rvc: false, deecho: false }),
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

export const QualityOption = z.object({
  quality: ModelQuality,
  sizeGb: z.number(),
});
export type QualityOption = z.infer<typeof QualityOption>;

export const HardwareInfo = z.object({
  platform: z.string(),
  cpu: z.string(),
  cores: z.number().int(),
  ramGb: z.number(),
  gpus: z.array(z.object({ name: z.string(), vramGb: z.number(), vendor: z.enum(["nvidia", "amd", "intel", "other"]) })),
  backend: GpuBackend,
  freeDiskGb: z.number(),
  modelsDir: z.string(),
  canDownloadEngine: z.boolean(),
});
export type HardwareInfo = z.infer<typeof HardwareInfo>;
