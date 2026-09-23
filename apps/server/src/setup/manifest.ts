import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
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
  type GpuBackend,
  type LmSize,
  type ModelQuality,
  type ModelTier,
  type SetupPlan,
} from "@opensuno/shared";
import { config, paths } from "../config";
import { fileBytes } from "./availability";
import { yue2InstalledQualities, yue2Ready } from "./yue2-manifest";

const onWindows = process.platform === "win32";
const binaryBase = "https://www.serveurperso.com/temp/acestep.cpp-win64/build/Release/";
const modelBase = "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/main/";
const whisperBase = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/";
const vadBase = "https://huggingface.co/ggml-org/whisper-vad/resolve/main/";

const coreBinaries = [
  "ace-server.exe",
  "neural-codec.exe",
  "mp3-codec.exe",
  "ggml.dll",
  "ggml-base.dll",
  "ggml-cpu-x64.dll",
  "ggml-cpu-sse42.dll",
  "ggml-cpu-sandybridge.dll",
  "ggml-cpu-haswell.dll",
  "ggml-cpu-skylakex.dll",
  "ggml-cpu-icelake.dll",
  "ggml-cpu-alderlake.dll",
  "ggml-cpu-cannonlake.dll",
  "ggml-cpu-cascadelake.dll",
];

const backendDlls: Record<GpuBackend, string[]> = {
  auto: ["ggml-cuda.dll", "ggml-vulkan.dll"],
  cuda: ["ggml-cuda.dll"],
  vulkan: ["ggml-vulkan.dll"],
  cpu: [],
};

function item(id: string, label: string, url: string, dest: string, bytes = 0): DownloadItem {
  return { id, label, url, dest, bytes, received: 0, state: "pending", error: "" };
}

function modelItem(name: string, label: string): DownloadItem {
  const file = `${name}.gguf`;
  return item(`model:${name}`, label, `${modelBase}${file}`, resolve(config.modelsDir, file), fileBytes(name));
}

export function engineBinary() {
  return resolve(paths.engine, onWindows ? "ace-server.exe" : "ace-server");
}

export function binaryItems(backend: GpuBackend): DownloadItem[] {
  if (!onWindows) return [];
  const files = [...coreBinaries, ...backendDlls[backend]];
  return files.map((file) => item(`bin:${file}`, file, `${binaryBase}${file}`, resolve(paths.engine, file)));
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

export function planItems(plan: SetupPlan): DownloadItem[] {
  return [...binaryItems(plan.backend), ...modelItems(plan.tiers, plan.lm, plan.modelQuality, plan.lmQuality)];
}

export function modelInstalled(name: string) {
  const file = resolve(config.modelsDir, `${name}.gguf`);
  if (!existsSync(file)) return false;
  const expected = fileBytes(name);
  return expected > 0 ? statSync(file).size === expected : statSync(file).size > 0;
}

export function installedTiers(): ModelTier[] {
  const ace = aceTiers.filter((tier) => ditQualities[tier].some((quality) => modelInstalled(ditFile(tier, quality))));
  return yue2Ready() ? [...ace, "yue2"] : ace;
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

export function engineInstalled() {
  if (onWindows) return existsSync(resolve(paths.engine, "ace-server.exe")) && existsSync(resolve(paths.engine, "ggml.dll"));
  if (!existsSync(engineBinary())) return false;
  return readdirSync(paths.engine).some((file) => file.startsWith("libggml"));
}

export function resolveInstalledModel(file: string) {
  if (existsSync(resolve(config.modelsDir, file))) return file;
  const name = file.replace(/\.gguf$/, "");
  const match = name.match(/^(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)$/);
  if (!match) return file;
  const family = match[1];
  const wanted = match[2] as ModelQuality;
  const rank = (quality: ModelQuality) => modelQualities.indexOf(quality);
  const installed = readdirSync(config.modelsDir)
    .map((f) => f.match(/^(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)\.gguf$/))
    .filter((m): m is RegExpMatchArray => m !== null && m[1] === family)
    .map((m) => m[2] as ModelQuality)
    .sort((a, b) => rank(a) - rank(b));
  if (installed.length === 0) return file;
  const lower = installed.filter((quality) => rank(quality) <= rank(wanted));
  return `${family}-${lower.length > 0 ? lower[lower.length - 1] : installed[0]}.gguf`;
}

export function bakedModel(synth: string, adapter: string) {
  const match = synth.match(/^(.+)-(Q4_K_M|Q5_K_M|Q6_K|Q8_0|BF16)\.gguf$/);
  if (!match) return null;
  const stem = basename(adapter.replaceAll("\\", "/"), ".safetensors");
  if (!stem) return null;
  const file = resolveInstalledModel(`${match[1]}+${stem}-${match[2]}.gguf`);
  return existsSync(resolve(config.modelsDir, file)) ? file : null;
}
