import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { runoFileBytes, voiceContentFile, voiceFiles, voicePitchFile, voiceSharedFile, type DownloadItem } from "@runo/shared";
import { config, paths } from "../config";

const onWindows = process.platform === "win32";
export const runoModelsBase = "https://huggingface.co/HoppouAI/Runo-Models/resolve/main/";

export const runoBytes = runoFileBytes;

export function runoModelDir(path: string) {
  if (path.startsWith("flash/")) return paths.flashModels;
  if (path.startsWith("yue2/")) return paths.yue2Models;
  if (path.startsWith("common/")) return paths.commonModels;
  if (path.startsWith("rvc/")) return paths.rvcBases;
  if (/^(stem-fission|bs-roformer)-/.test(path)) return config.modelsDir;
  return null;
}

export function runoBinary() {
  return resolve(paths.runoEngine, onWindows ? "runo-server.exe" : "runo-server");
}

export function runoInstalled() {
  return existsSync(runoBinary());
}

export function runoModelItem(path: string, label: string, dir: string): DownloadItem {
  const file = path.split("/").pop() ?? path;
  return { id: `model:${path}`, label, url: `${runoModelsBase}${path}`, dest: resolve(dir, file), bytes: runoBytes(path), received: 0, state: "pending", error: "" };
}

const commonFile = (path: string) => resolve(paths.commonModels, path.split("/")[1] as string);
export const voiceSharedPath = () => commonFile(voiceSharedFile);

export const missingFiles = (files: string[]) => files.filter((path) => !existsSync(commonFile(path)));

export function missingVoiceFiles(engine: { voicePitch: boolean; rvc: boolean }) {
  return voiceFiles.map((f) => f.path).filter((path) => (engine.voicePitch || path !== voicePitchFile) && (engine.rvc || path !== voiceContentFile) && !existsSync(commonFile(path)));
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
