import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import type { DownloadItem, GpuBackend } from "@runo/shared";
import { paths } from "../config";

const onWindows = process.platform === "win32";
const releaseBase = process.env.RUNO_ENGINE_RELEASE ?? "https://github.com/HoppouAI/runo.cpp/releases/latest/download/";
export const runoModelsBase = "https://huggingface.co/HoppouAI/Runo-Models/resolve/main/";

const runoModelBytes: Record<string, number> = {
  "acestep-v15-xl-hoppouai-fast-v1-Q8_0.gguf": 5305828768,
  "acestep-v15-xl-hoppouai-v1-Q8_0.gguf": 5305828768,
  "acestep-v15-xl-hoppouai-v2-Q8_0.gguf": 5305829088,
  "acestep-v15-xl-turbostudio-Q8_0.gguf": 5305828800,
  "common/flash-audiotok-v1-f16.gguf": 868580032,
  "common/sheetsage2-f16.gguf": 1357653312,
  "common/sheetsage2-refined-f16.gguf": 1417371584,
  "common/yue2-audiotok-f16.gguf": 1209265792,
  "common/yue2-audiotok-wannabe-v3-f16.gguf": 868580096,
  "common/lyrics-ctc-f16.gguf": 1167527776,
  "flash/audiotok-proj.gguf": 34637312,
  "flash/decoder.gguf": 724317600,
  "flash/dit.gguf": 5930142496,
  "flash/drafter-Q8_0.gguf": 1188973824,
  "flash/encoder.gguf": 191639488,
  "flash/encoder-ms2.gguf": 82113600,
  "flash/hissyfilter.gguf": 950688,
  "flash/lm-Q4_K_M.gguf": 1547020160,
  "flash/lm-Q8_0.gguf": 2293199008,
  "flash/lm-audiotok.gguf": 4119343648,
  "flash/lm.gguf": 4119343648,
  "flash/translator.gguf": 85589600,
  "yue2/yue2-3b-q8_0.gguf": 3807465536,
  "yue2/yue2-ftw-4.6b-q8_0.gguf": 4877374880,
  "yue2/yue2-vae-f16.gguf": 265381536,
};

export function runoBytes(path: string) {
  return runoModelBytes[path] ?? 0;
}

export function runoBinary() {
  return resolve(paths.runoEngine, onWindows ? "runo-server.exe" : "runo-server");
}

export function runoInstalled() {
  return existsSync(runoBinary());
}

export function engineAsset(backend: GpuBackend) {
  const gpu = backend === "cuda" ? "cuda" : "vulkan";
  if (onWindows) return `runo-server-windows-${gpu}.zip`;
  if (process.platform === "linux" && process.arch === "x64" && gpu === "cuda") return "runo-server-linux-cuda.tar.gz";
  return null;
}

export const engineGb: Record<"cuda" | "vulkan", number> = { cuda: 0.5, vulkan: 0.03 };

export function engineItems(backend: GpuBackend): DownloadItem[] {
  if (runoInstalled()) return [];
  const asset = engineAsset(backend);
  if (!asset) return [];
  return [{ id: `engine:${asset}`, label: "Runo engine", url: `${releaseBase}${asset}`, dest: resolve(paths.runoEngine, asset), bytes: 0, received: 0, state: "pending", error: "" }];
}

export function runoModelItem(path: string, label: string, dir: string): DownloadItem {
  const file = path.split("/").pop() ?? path;
  return { id: `model:${path}`, label, url: `${runoModelsBase}${path}`, dest: resolve(dir, file), bytes: runoBytes(path), received: 0, state: "pending", error: "" };
}

let hfToken: string | null | undefined;

export function authHeaders(url: string): Record<string, string> {
  if (!url.startsWith("https://huggingface.co/")) return {};
  if (hfToken === undefined) {
    hfToken = process.env.HF_TOKEN?.trim() || null;
    const file = resolve(process.env.HF_HOME ?? resolve(homedir(), ".cache", "huggingface"), "token");
    if (!hfToken && existsSync(file)) hfToken = readFileSync(file, "utf8").trim() || null;
  }
  return hfToken ? { authorization: `Bearer ${hfToken}` } : {};
}
