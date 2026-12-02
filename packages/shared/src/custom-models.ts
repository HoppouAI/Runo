import { z } from "zod";
import { aceTiers, LmSize, ModelQuality, ModelTier, tierInfo, type TierInfo } from "./engine";
import type { PickerModel } from "./settings";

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
  const tier = aceTiers.find((t) => tierInfo[t].dit === m[1]);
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

export const CustomLm = z.object({
  file: z.string(),
  name: z.string(),
  size: LmSize,
  quality: ModelQuality,
  bytes: z.number(),
});
export type CustomLm = z.infer<typeof CustomLm>;

export const customLmPattern = /^acestep-5Hz-lm-(0\.6B|1\.7B|4B)[-+](.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)\.gguf$/;

export function parseCustomLm(file: string) {
  const m = file.match(customLmPattern);
  if (!m) return null;
  return { size: m[1] as LmSize, stem: m[2]!, quality: m[3] as ModelQuality };
}

export const loraStem = (id: string) => id.replace(/\.safetensors$/i, "");

export function bakedLoraClash(loraId: string | null | undefined, model: CustomModel | null | undefined) {
  return !!loraId && !!model && loraStem(loraId) === model.lora;
}

export const pickerTierKey = (tier: ModelTier) => `tier:${tier}`;
export const pickerCustomKey = (file: string) => `custom:${file}`;

export function customModelBlurb(m: CustomModel) {
  return `Built on ${tierInfo[m.tier].label}, ${m.quality}${tierFor(m.tier, m.file).turboMerge ? `, ${turboMergeSteps} steps` : ""}`;
}

export function pickerShown(models: Record<string, PickerModel>, key: string) {
  return !models[key]?.off;
}

export function pickerName(models: Record<string, PickerModel>, key: string, fallback: string) {
  return models[key]?.name?.trim() || fallback;
}

export function pickerBlurb(models: Record<string, PickerModel>, key: string, fallback: string) {
  return models[key]?.blurb.trim() || fallback;
}
