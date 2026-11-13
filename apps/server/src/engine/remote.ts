import { aceTiers, ditFile, ditQualities, lmFileFor, lmQualities, sepModels, type EngineFeatures, type LmSize, type ModelTier, type SepModel } from "@runo/shared";

export function cleanEngineUrl(raw: string) {
  const text = raw.trim().replace(/\/+$/, "");
  if (!text) return "";
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:" ? text : "";
  } catch {
    return "";
  }
}

export function engineHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function remoteTiers(dit: string[]): ModelTier[] {
  return aceTiers.filter((tier) => ditQualities[tier].some((quality) => dit.includes(`${ditFile(tier, quality)}.gguf`)));
}

export function remoteLmSizes(lm: string[]): LmSize[] {
  return (Object.keys(lmQualities) as LmSize[]).filter((size) => lmQualities[size].some((quality) => lm.includes(`${lmFileFor(size, quality)}.gguf`)));
}

export function remoteFeatures(defaults: Record<string, unknown>): EngineFeatures {
  const remake = "remake_before" in defaults;
  return { flowEdit: "flow_edit_strength" in defaults, vramBudget: false, remake, remakeOrder: remake, remakeListen: remake, lmRemix: "lm_source_codes" in defaults, idleUnload: false, lmBatch: false };
}

export function missingRemoteSep(have: string[], models: SepModel[]) {
  return models.filter((m) => !have.includes(sepModels[m]));
}
