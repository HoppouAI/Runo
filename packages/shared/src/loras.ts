import { z } from "zod";

export const loraFamilies = ["2b", "xl", "flash", "flash-dit", "v1", "unknown"] as const;
export const LoraFamily = z.enum(loraFamilies);
export type LoraFamily = z.infer<typeof LoraFamily>;

export const loraFamilyLabels: Record<LoraFamily, string> = {
  "2b": "2B",
  xl: "XL",
  flash: "Flash",
  "flash-dit": "Flash DiT",
  v1: "1.0",
  unknown: "Unknown",
};

export const loraLayouts = ["file", "folder"] as const;
export const LoraLayout = z.enum(loraLayouts);
export type LoraLayout = z.infer<typeof LoraLayout>;

export const Lora = z.object({
  id: z.string(),
  name: z.string(),
  notes: z.string().default(""),
  family: LoraFamily,
  algorithm: z.string().default("lora"),
  layout: LoraLayout,
  rank: z.number().int().default(0),
  trigger: z.string().default(""),
  bytes: z.number().default(0),
  favorite: z.boolean().default(false),
  loaded: z.boolean().default(false),
  createdAt: z.string(),
});
export type Lora = z.infer<typeof Lora>;

export type LoraList = { loras: Lora[]; folder: string };

export const LoraPatch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  notes: z.string().max(500).optional(),
  favorite: z.boolean().optional(),
  family: z.enum(["flash", "flash-dit"]).optional(),
});
export type LoraPatch = z.infer<typeof LoraPatch>;

export const LoraFetchRequest = z.object({ source: z.string().trim().min(1).max(500) });
export type LoraFetchRequest = z.infer<typeof LoraFetchRequest>;

export const loraScaleMax = 150;
export const loraScaleDefault = 100;

export const LoraPick = z.object({
  id: z.string().min(1),
  scale: z.number().int().min(0).max(loraScaleMax).default(loraScaleDefault),
});
export type LoraPick = z.infer<typeof LoraPick>;

export function loraDisplayName(id: string) {
  return id.replace(/\.safetensors$/i, "");
}

export const mergeModes = ["concat", "svd"] as const;
export const LoraMergeMode = z.enum(mergeModes);
export type LoraMergeMode = z.infer<typeof LoraMergeMode>;

export const mergeWeightMax = 200;

export const LoraMergePart = z.object({
  id: z.string().min(1),
  weight: z.number().int().min(0).max(mergeWeightMax).default(100),
});
export type LoraMergePart = z.infer<typeof LoraMergePart>;

export const LoraMergeRequest = z.object({
  name: z.string().trim().min(1).max(80),
  inputs: z.array(LoraMergePart).min(2).max(6),
  mode: LoraMergeMode.default("concat"),
  rank: z.number().int().min(1).max(512).nullable().default(null),
});
export type LoraMergeRequest = z.infer<typeof LoraMergeRequest>;

export const LoraMergeResult = z.object({
  id: z.string(),
  modules: z.number().int(),
  rank: z.number().int(),
  skipped: z.array(z.string()).default([]),
  skippedCount: z.number().int().default(0),
});
export type LoraMergeResult = z.infer<typeof LoraMergeResult>;
