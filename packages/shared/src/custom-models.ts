import { z } from "zod";
import { ModelQuality, ModelTier } from "./engine";

export const CustomModel = z.object({
  file: z.string(),
  name: z.string(),
  lora: z.string(),
  tier: ModelTier,
  quality: ModelQuality,
  bytes: z.number(),
});
export type CustomModel = z.infer<typeof CustomModel>;

export const customModelPattern = /^(.+)\+(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)\.gguf$/;

export const loraStem = (id: string) => id.replace(/\.safetensors$/i, "");

export function bakedLoraClash(loraId: string | null | undefined, model: CustomModel | null | undefined) {
  return !!loraId && !!model && loraStem(loraId) === model.lora;
}
