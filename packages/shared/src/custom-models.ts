import { z } from "zod";
import { modelTiers, ModelQuality, ModelTier, tierInfo, type TierInfo } from "./engine";

export const CustomModel = z.object({
  file: z.string(),
  name: z.string(),
  lora: z.string(),
  tier: ModelTier,
  quality: ModelQuality,
  bytes: z.number(),
  turbo: z.boolean().default(false),
});
export type CustomModel = z.infer<typeof CustomModel>;

export const customModelPattern = /^(.+)\+(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)\.gguf$/;

export const turboMergeSteps = 8;
export const turboMergeShift = 3;

export function parseCustomModel(file: string) {
  const m = file.match(customModelPattern);
  if (!m) return null;
  const tier = modelTiers.find((t) => tierInfo[t].dit === m[1]);
  if (!tier) return null;
  const stem = m[2]!;
  return { tier, stem, quality: m[3] as ModelQuality, turbo: !tierInfo[tier].turbo && /turbo/i.test(stem) };
}

export function tierFor(tier: ModelTier, customFile: string | null | undefined): TierInfo & { turboMerge: boolean } {
  const info = tierInfo[tier];
  const custom = customFile ? parseCustomModel(customFile) : null;
  const turboMerge = !!info.merge || (!!custom && custom.tier === tier && custom.turbo);
  return turboMerge ? { ...info, turbo: true, steps: turboMergeSteps, turboMerge } : { ...info, turboMerge };
}

export const loraStem = (id: string) => id.replace(/\.safetensors$/i, "");

export function bakedLoraClash(loraId: string | null | undefined, model: CustomModel | null | undefined) {
  return !!loraId && !!model && loraStem(loraId) === model.lora;
}
