import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import {
  aceTiers,
  assistFileName,
  assistModelInfo,
  assistModels,
  ditFile,
  ditQualities,
  embeddingFileFor,
  embeddingQualities,
  lmFileFor,
  lmQualities,
  modelQualities,
  tierInfo,
  vaeFile,
  whisperModelInfo,
  whisperModels,
  whisperVad,
  type DownloadItem,
  type LmSize,
  type ModelQuality,
  type ModelTier,
} from "@runo/shared";
import { config } from "../config";
import { fileBytes } from "./availability";
import { runoBytes, runoModelItem } from "./runo-manifest";
import { yue2InstalledQualities, yue2Ready } from "./yue2-manifest";
import { flashReady } from "./flash-manifest";

const modelBase = "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/main/";
const whisperBase = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/";
const vadBase = "https://huggingface.co/ggml-org/whisper-vad/resolve/main/";

function item(id: string, label: string, url: string, dest: string, bytes = 0): DownloadItem {
  return { id, label, url, dest, bytes, received: 0, state: "pending", error: "" };
}

function modelItem(name: string, label: string): DownloadItem {
  const file = `${name}.gguf`;
  if (runoBytes(file)) return runoModelItem(file, label, config.modelsDir);
  return item(`model:${name}`, label, `${modelBase}${file}`, resolve(config.modelsDir, file), fileBytes(name));
}

export function modelItems(tiers: ModelTier[], lm: LmSize, modelQuality: ModelQuality, lmQuality: ModelQuality): DownloadItem[] {
  const items = [
    modelItem(embeddingFileFor(modelQuality), "Text encoder"),
    modelItem(vaeFile, "Audio codec"),
    modelItem(lmFileFor(lm, lmQuality), `Composer ${lm}`),
  ];
  for (const tier of tiers) {
    if (tierInfo[tier].engine !== "ace") continue;
    items.push(modelItem(ditFile(tier, modelQuality), `${tierInfo[tier].label} model`));
  }
  return items;
}

export function assistModelItems(id: string, quality: string): DownloadItem[] {
  const info = assistModelInfo(id);
  if (!info || !info.qualities.includes(quality)) return [];
  const file = assistFileName(info.id, quality);
  const url = `https://huggingface.co/${info.repo}/resolve/main/${file}`;
  return [item(`assist:${file}`, info.label, url, resolve(config.assistModelsDir, file), info.sizeBytes[quality] ?? 0)];
}

export function installedAssistQualities(): Record<string, string[]> {
  const installed: Record<string, string[]> = {};
  for (const info of assistModels) {
    installed[info.id] = info.qualities.filter((quality) => fileInstalled(assistFileName(info.id, quality), info.sizeBytes[quality] ?? 0, config.assistModelsDir));
  }
  return installed;
}

export function whisperModelItems(id: string): DownloadItem[] {
  const info = whisperModelInfo(id);
  if (!info) return [];
  const items = [item(`whisper:${info.file}`, info.label, `${whisperBase}${info.file}`, resolve(config.whisperModelsDir, info.file), info.sizeBytes)];
  if (!vadModelInstalled()) {
    items.push(item(`whisper:${whisperVad.file}`, "Voice activity detector", `${vadBase}${whisperVad.file}`, resolve(config.whisperModelsDir, whisperVad.file), whisperVad.sizeBytes));
  }
  return items;
}

export function installedWhisperModels(): string[] {
  return whisperModels.filter((model) => fileInstalled(model.file, model.sizeBytes, config.whisperModelsDir)).map((model) => model.id);
}

export function vadModelInstalled() {
  return fileInstalled(whisperVad.file, whisperVad.sizeBytes, config.whisperModelsDir);
}

function fileInstalled(file: string, expected: number, dir: string) {
  const path = resolve(dir, file);
  if (!existsSync(path)) return false;
  return expected > 0 ? statSync(path).size === expected : statSync(path).size > 0;
}

export function modelInstalled(name: string) {
  const file = resolve(config.modelsDir, `${name}.gguf`);
  if (!existsSync(file)) return false;
  const expected = fileBytes(name) || runoBytes(`${name}.gguf`);
  return expected > 0 ? statSync(file).size === expected : statSync(file).size > 0;
}

function aceDitTiers() {
  return aceTiers.filter((tier) => ditQualities[tier].some((quality) => modelInstalled(ditFile(tier, quality))));
}

export function aceListenReady() {
  return modelInstalled(vaeFile) && installedLmSizes().length > 0 && aceDitTiers().length > 0;
}

export function listenItems(): DownloadItem[] {
  const items: DownloadItem[] = [];
  if (!modelInstalled(vaeFile)) items.push(modelItem(vaeFile, "Audio codec"));
  if (aceDitTiers().length === 0) items.push(modelItem(ditFile("fast", "Q8_0"), "Audio tokenizer"));
  if (installedLmSizes().length === 0) items.push(modelItem(lmFileFor("1.7B", "Q8_0"), "Song listener"));
  return items;
}

export function installedTiers(): ModelTier[] {
  const ace = coreModelsInstalled() && installedLmSizes().length > 0 ? aceDitTiers() : [];
  return [...ace, ...(yue2Ready() ? (["yue2"] as const) : []), ...(flashReady() ? (["flash"] as const) : [])];
}

export function installedLmSizes(): LmSize[] {
  return (Object.keys(lmQualities) as LmSize[]).filter((size) => lmQualities[size].some((quality) => modelInstalled(lmFileFor(size, quality))));
}

export function installedQualities(): Record<string, ModelQuality[]> {
  const installed: Record<string, ModelQuality[]> = {};
  for (const tier of aceTiers) {
    installed[tier] = ditQualities[tier].filter((quality) => modelInstalled(ditFile(tier, quality)));
  }
  installed.yue2 = yue2InstalledQualities();
  for (const size of Object.keys(lmQualities) as LmSize[]) {
    installed[size] = lmQualities[size].filter((quality) => modelInstalled(lmFileFor(size, quality)));
  }
  return installed;
}

export function embeddingInstalled() {
  return embeddingQualities.some((quality) => modelInstalled(embeddingFileFor(quality)));
}

export function coreModelsInstalled() {
  return embeddingInstalled() && modelInstalled(vaeFile);
}

export function aceReady() {
  return coreModelsInstalled() && installedLmSizes().length > 0 && aceTiers.some((tier) => ditQualities[tier].some((quality) => modelInstalled(ditFile(tier, quality))));
}

export function pickModelFile(files: string[], file: string) {
  if (files.includes(file)) return file;
  const name = file.replace(/\.gguf$/, "");
  const match = name.match(/^(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)$/);
  if (!match) return file;
  const family = match[1];
  const wanted = match[2] as ModelQuality;
  const rank = (quality: ModelQuality) => modelQualities.indexOf(quality);
  const installed = files
    .map((f) => f.match(/^(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)\.gguf$/))
    .filter((m): m is RegExpMatchArray => m !== null && m[1] === family)
    .map((m) => m[2] as ModelQuality)
    .sort((a, b) => rank(a) - rank(b));
  if (installed.length === 0) return file;
  const lower = installed.filter((quality) => rank(quality) <= rank(wanted));
  return `${family}-${lower.length > 0 ? lower[lower.length - 1] : installed[0]}.gguf`;
}

export function resolveInstalledModel(file: string) {
  if (existsSync(resolve(config.modelsDir, file))) return file;
  return pickModelFile(readdirSync(config.modelsDir), file);
}
