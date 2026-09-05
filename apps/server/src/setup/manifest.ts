import { resolve } from "node:path";
import { existsSync, readdirSync, statSync } from "node:fs";
import {
  embeddingFile,
  lmFile,
  tierInfo,
  vaeFile,
  type DownloadItem,
  type GpuBackend,
  type LmSize,
  type ModelTier,
  type SetupPlan,
} from "@opensuno/shared";
import { config, paths } from "../config";

const onWindows = process.platform === "win32";
const binaryBase = "https://www.serveurperso.com/temp/acestep.cpp-win64/build/Release/";
const modelBase = "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/main/";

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

const modelBytes: Record<string, number> = {
  "Qwen3-Embedding-0.6B-Q8_0": 784144960,
  "acestep-5Hz-lm-0.6B-Q8_0": 709846656,
  "acestep-5Hz-lm-1.7B-Q8_0": 1975837568,
  "acestep-5Hz-lm-4B-Q8_0": 4457323648,
  "acestep-v15-turbo-Q8_0": 2549528000,
  "acestep-v15-sft-Q8_0": 2549527936,
  "acestep-v15-base-Q8_0": 2549527936,
  "acestep-v15-xl-turbo-Q8_0": 5305828736,
  "acestep-v15-xl-sft-Q8_0": 5305828704,
  "acestep-v15-xl-sftturbo50-Q8_0": 5305828768,
  "acestep-v15-xl-base-Q8_0": 5305828704,
  "vae-BF16": 337420928,
};

function item(id: string, label: string, url: string, dest: string, bytes = 0): DownloadItem {
  return { id, label, url, dest, bytes, received: 0, state: "pending", error: "" };
}

function modelItem(name: string, label: string): DownloadItem {
  const file = `${name}.gguf`;
  return item(`model:${name}`, label, `${modelBase}${file}`, resolve(config.modelsDir, file), modelBytes[name] ?? 0);
}

export function engineBinary() {
  return resolve(paths.engine, onWindows ? "ace-server.exe" : "ace-server");
}

export function binaryItems(backend: GpuBackend): DownloadItem[] {
  if (!onWindows) return [];
  const files = [...coreBinaries, ...backendDlls[backend]];
  return files.map((file) => item(`bin:${file}`, file, `${binaryBase}${file}`, resolve(paths.engine, file)));
}

export function modelItems(tiers: ModelTier[], lm: LmSize): DownloadItem[] {
  const items = [
    modelItem(embeddingFile, "Text encoder"),
    modelItem(vaeFile, "Audio codec"),
    modelItem(lmFile[lm], `Composer ${lm}`),
  ];
  for (const tier of tiers) items.push(modelItem(tierInfo[tier].dit, `${tierInfo[tier].label} model`));
  return items;
}

export function planItems(plan: SetupPlan): DownloadItem[] {
  return [...binaryItems(plan.backend), ...modelItems(plan.tiers, plan.lm)];
}

export function modelInstalled(name: string) {
  const file = resolve(config.modelsDir, `${name}.gguf`);
  if (!existsSync(file)) return false;
  const expected = modelBytes[name];
  return expected ? statSync(file).size === expected : statSync(file).size > 0;
}

export function installedTiers(): ModelTier[] {
  return (Object.keys(tierInfo) as ModelTier[]).filter((tier) => modelInstalled(tierInfo[tier].dit));
}

export function installedLmSizes(): LmSize[] {
  return (Object.keys(lmFile) as LmSize[]).filter((size) => modelInstalled(lmFile[size]));
}

export function engineInstalled() {
  if (onWindows) return existsSync(resolve(paths.engine, "ace-server.exe")) && existsSync(resolve(paths.engine, "ggml.dll"));
  if (!existsSync(engineBinary())) return false;
  return readdirSync(paths.engine).some((file) => file.startsWith("libggml"));
}

export function coreModelsInstalled() {
  return modelInstalled(embeddingFile) && modelInstalled(vaeFile);
}
