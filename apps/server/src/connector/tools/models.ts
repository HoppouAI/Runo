import { byEnginePriority, ConnectorError, customModelBlurb, flashSamplerInfo, pickerBlurb, pickerCustomKey, pickerName, pickerShown, pickerTierKey, tierInfo, type CustomModel, type ModelTier } from "@runo/shared";
import type { Host } from "../host";

const can: Record<"flash" | "yue2" | "ace", string[]> = {
  flash: ["songs", "covers (remix, no_score)", "mashups of 2 songs", "extend", "sample", "replace_section"],
  yue2: ["songs", "covers", "mashups of 2 songs", "continue_melody"],
  ace: ["songs", "covers (v1, v2, v3)", "mashups", "remaster", "extend", "intro", "replace_section", "sample", "join", "new_render"],
};

export type ModelChoice = { id: string; name: string; tier: ModelTier; custom: string };

export async function modelsFor(host: Host) {
  const settings = host.ctx.settings.get();
  const picks = settings.pickerModels;
  const customs = await host.api<CustomModel[]>("GET", "/custom-models");
  const installed = host.ctx.engine.status().installedTiers;
  const tiers = byEnginePriority(installed.filter((t) => pickerShown(picks, pickerTierKey(t))));
  const active = customs.find((m) => m.file === settings.customModel && m.tier === settings.modelTier);
  const plain = tiers.map((t) => ({
    id: t as string,
    name: pickerName(picks, pickerTierKey(t), tierInfo[t].label),
    tier: t,
    custom: "",
    about: pickerBlurb(picks, pickerTierKey(t), tierInfo[t].blurb),
    engine: tierInfo[t].engine,
    can: [...can[tierInfo[t].engine], ...(tierInfo[t].stems ? ["add_part", "add_instrumental"] : [])],
    default: !active && settings.modelTier === t,
  }));
  const mixed = customs
    .filter((m) => pickerShown(picks, pickerCustomKey(m.file)))
    .map((m) => ({ id: m.file, name: pickerName(picks, pickerCustomKey(m.file), m.name), tier: m.tier, custom: m.file, about: pickerBlurb(picks, pickerCustomKey(m.file), customModelBlurb(m)), engine: tierInfo[m.tier].engine, can: can.ace, default: active === m }));
  return [...plain, ...mixed];
}

export async function pickModel(host: Host, wanted: string | undefined): Promise<ModelChoice> {
  const models = await modelsFor(host);
  const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");
  const found = wanted ? (models.find((m) => m.id === wanted) ?? models.find((m) => same(m.name, wanted) || same(m.id, wanted))) : models.find((m) => m.default);
  if (found) return found;
  if (!wanted && models[0]) return models[0];
  throw new ConnectorError(models.length ? `There is no model called ${wanted ?? "that"} here. Pick one of: ${models.map((m) => `${m.id} (${m.name})`).join(", ")}` : "No models are installed on this server yet");
}

export const engineOf = (model: ModelChoice) => tierInfo[model.tier].engine;
export const samplers = Object.entries(flashSamplerInfo).map(([id, s]) => `${id}: ${s.label}`);
