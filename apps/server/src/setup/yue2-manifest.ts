import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { ditFile, yue2BackboneFiles, yue2Bytes, yue2Files, yue2Qualities, type ModelQuality, type Yue2Backbone } from "@runo/shared";
import { paths } from "../config";
import { unifiedEngines } from "./runo-manifest";

const onWindows = process.platform === "win32";

export function yue2Binary() {
  return resolve(paths.yue2Engine, onWindows ? "yue2-server.exe" : "yue2-server");
}

export function yue2EngineInstalled() {
  if (unifiedEngines()) return true;
  if (!existsSync(yue2Binary())) return false;
  if (onWindows) return existsSync(resolve(paths.yue2Engine, "ggml.dll"));
  return readdirSync(paths.yue2Engine).some((file) => file.startsWith("libggml"));
}

export function yue2ModelInstalled(name: string) {
  const file = [paths.commonModels, paths.yue2Models].map((dir) => resolve(dir, `${name}.gguf`)).find((path) => existsSync(path));
  if (!file) return false;
  const expected = yue2Bytes[name] ?? 0;
  const size = statSync(file).size;
  return expected > 0 ? size === expected : size > 0;
}

export function yue2ModelDirs() {
  return existsSync(paths.commonModels) ? [paths.yue2Models, paths.commonModels] : [paths.yue2Models];
}

export function yue2InstalledQualities(): ModelQuality[] {
  return yue2Qualities.filter((quality) => yue2ModelInstalled(ditFile("yue2", quality)));
}

export function yue2Installed() {
  return {
    engine: yue2EngineInstalled(),
    lm: yue2InstalledQualities(),
    vae: yue2ModelInstalled(yue2Files.vae),
    vaeLegacy: yue2ModelInstalled(yue2Files.vaeLegacy),
    rsTw: yue2ModelInstalled(yue2BackboneFiles["rs-tw"]),
    ftw: yue2ModelInstalled(yue2BackboneFiles.ftw),
    transcriber: yue2ModelInstalled(yue2Files.transcriber),
    transcriberRefined: yue2ModelInstalled(yue2Files.transcriberRefined),
    tokenizer: yue2ModelInstalled(yue2Files.tokenizer),
    tokenizerWannabe: yue2ModelInstalled(yue2Files.tokenizerWannabe),
    tokenizerFlash: yue2ModelInstalled(yue2Files.tokenizerFlash),
  };
}

export function yue2Ready() {
  const installed = yue2Installed();
  return installed.engine && installed.lm.length > 0 && installed.vae;
}

export function resolveYue2Model(quality: ModelQuality, backbone: Yue2Backbone = "stock") {
  if (backbone !== "stock" && yue2ModelInstalled(yue2BackboneFiles[backbone])) return yue2BackboneFiles[backbone];
  const wanted = ditFile("yue2", quality);
  if (yue2ModelInstalled(wanted)) return wanted;
  const installed = yue2InstalledQualities();
  const fallback = installed.includes("Q8_0") ? "Q8_0" : installed[0];
  return fallback ? ditFile("yue2", fallback) : wanted;
}
