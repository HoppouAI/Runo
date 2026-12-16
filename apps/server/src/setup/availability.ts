import {
  ditFile,
  ditQualities,
  lmFileFor,
  lmQualities,
  tierInfo,
  type LmSize,
  type ModelQuality,
  type ModelTier,
  type QualityOption,
} from "@runo/shared";
import { runoBytes } from "./runo-manifest";

const treeUrl = "https://huggingface.co/api/models/Serveurperso/ACE-Step-1.5-GGUF/tree/main";

const filePattern =
  /^(acestep-v15-(turbo|sft|base|xl-turbo|xl-sftturbo50|xl-sft|xl-base)|acestep-5Hz-lm-(0\.6B|1\.7B|4B)|Qwen3-Embedding-0\.6B|vae)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)$/;

const knownBytes: Record<string, number> = {
  "acestep-v15-turbo-BF16": 4791642080,
  "acestep-v15-turbo-Q4_K_M": 1445710272,
  "acestep-v15-turbo-Q5_K_M": 1700140224,
  "acestep-v15-turbo-Q6_K": 1970472064,
  "acestep-v15-turbo-Q8_0": 2549528000,
  "acestep-v15-sft-BF16": 4791642016,
  "acestep-v15-sft-Q4_K_M": 1445710208,
  "acestep-v15-sft-Q5_K_M": 1700140160,
  "acestep-v15-sft-Q6_K": 1970472000,
  "acestep-v15-sft-Q8_0": 2549527936,
  "acestep-v15-base-BF16": 4791642016,
  "acestep-v15-base-Q4_K_M": 1445710208,
  "acestep-v15-base-Q5_K_M": 1700140160,
  "acestep-v15-base-Q6_K": 1970472000,
  "acestep-v15-base-Q8_0": 2549527936,
  "acestep-v15-xl-turbo-BF16": 9978530816,
  "acestep-v15-xl-turbo-Q4_K_M": 2989922688,
  "acestep-v15-xl-turbo-Q5_K_M": 3527566464,
  "acestep-v15-xl-turbo-Q6_K": 4098812992,
  "acestep-v15-xl-turbo-Q8_0": 5305828736,
  "acestep-v15-xl-sft-BF16": 9978530784,
  "acestep-v15-xl-sft-Q4_K_M": 2989922656,
  "acestep-v15-xl-sft-Q5_K_M": 3527566432,
  "acestep-v15-xl-sft-Q6_K": 4098812960,
  "acestep-v15-xl-sft-Q8_0": 5305828704,
  "acestep-v15-xl-sftturbo50-BF16": 9978530816,
  "acestep-v15-xl-sftturbo50-Q4_K_M": 2989922720,
  "acestep-v15-xl-sftturbo50-Q5_K_M": 3527566496,
  "acestep-v15-xl-sftturbo50-Q6_K": 4098813024,
  "acestep-v15-xl-sftturbo50-Q8_0": 5305828768,
  "acestep-v15-xl-base-BF16": 9978530784,
  "acestep-v15-xl-base-Q4_K_M": 2989922656,
  "acestep-v15-xl-base-Q5_K_M": 3527566432,
  "acestep-v15-xl-base-Q6_K": 4098812960,
  "acestep-v15-xl-base-Q8_0": 5305828704,
  "acestep-5Hz-lm-0.6B-BF16": 1331108128,
  "acestep-5Hz-lm-0.6B-Q8_0": 709846656,
  "acestep-5Hz-lm-1.7B-BF16": 3713827104,
  "acestep-5Hz-lm-1.7B-Q8_0": 1975837568,
  "acestep-5Hz-lm-4B-BF16": 8384454592,
  "acestep-5Hz-lm-4B-Q5_K_M": 3025965984,
  "acestep-5Hz-lm-4B-Q6_K": 3442713504,
  "acestep-5Hz-lm-4B-Q8_0": 4457323648,
  "Qwen3-Embedding-0.6B-BF16": 1196890592,
  "Qwen3-Embedding-0.6B-Q8_0": 784144960,
  "vae-BF16": 337420928,
  "yue2-3b-q8_0": 3807465536,
  "yue2-3b-bf16": 7163809856,
};

let liveBytes: Record<string, number> = {};

export function fileBytes(name: string) {
  return liveBytes[name] ?? knownBytes[name] ?? 0;
}

export async function refreshAvailability() {
  try {
    const res = await fetch(treeUrl, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return;
    const files = (await res.json()) as { path: string; lfs?: { size: number }; size?: number }[];
    const next: Record<string, number> = {};
    for (const file of files) {
      const name = file.path.replace(/\.gguf$/, "");
      if (!filePattern.test(name)) continue;
      next[name] = file.lfs?.size ?? file.size ?? 0;
    }
    if (Object.keys(next).length > 0) liveBytes = next;
  } catch {}
}

function option(name: string, quality: ModelQuality): QualityOption {
  return { quality, sizeGb: Math.round(((fileBytes(name) || runoBytes(`${name}.gguf`)) / 1e9) * 10) / 10 };
}

export function qualityOptions(): { dit: Record<string, QualityOption[]>; lm: Record<string, QualityOption[]> } {
  const dit: Record<string, QualityOption[]> = {};
  for (const tier of Object.keys(tierInfo) as ModelTier[]) {
    dit[tier] = ditQualities[tier].map((quality) => option(ditFile(tier, quality), quality));
  }
  const lm: Record<string, QualityOption[]> = {};
  for (const size of Object.keys(lmQualities) as LmSize[]) {
    lm[size] = lmQualities[size].map((quality) => option(lmFileFor(size, quality), quality));
  }
  return { dit, lm };
}