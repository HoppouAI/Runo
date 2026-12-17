import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { runoFileBytes, type DownloadItem, type GpuBackend } from "@runo/shared";
import { paths } from "../config";

const onWindows = process.platform === "win32";
const releaseBase = process.env.RUNO_ENGINE_RELEASE ?? "https://github.com/HoppouAI/runo.cpp/releases/latest/download/";
export const runoModelsBase = "https://huggingface.co/HoppouAI/Runo-Models/resolve/main/";

export const runoBytes = runoFileBytes;

export function runoModelDir(path: string) {
  if (path.startsWith("flash/")) return paths.flashModels;
  if (path.startsWith("yue2/")) return paths.yue2Models;
  if (path.startsWith("common/")) return paths.commonModels;
  return null;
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
