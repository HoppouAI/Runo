import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { ditFile, yue2BackboneFiles, yue2Bytes, yue2Files, yue2Qualities, yue2SliderLabels, type ModelQuality, type Yue2Backbone, type Yue2SliderEntry, type Yue2SliderMode } from "@runo/shared";
import { paths } from "../config";

const onWindows = process.platform === "win32";

export function yue2Binary() {
  return resolve(paths.yue2Engine, onWindows ? "yue2-server.exe" : "yue2-server");
}

export function yue2EngineInstalled() {
  if (!existsSync(yue2Binary())) return false;
  if (onWindows) return existsSync(resolve(paths.yue2Engine, "ggml.dll"));
  return readdirSync(paths.yue2Engine).some((file) => file.startsWith("libggml"));
}

export function yue2ModelInstalled(name: string) {
  const file = resolve(paths.yue2Models, `${name}.gguf`);
  if (!existsSync(file)) return false;
  const expected = yue2Bytes[name] ?? 0;
  const size = statSync(file).size;
  return expected > 0 ? size === expected : size > 0;
}

export function yue2InstalledQualities(): ModelQuality[] {
  return yue2Qualities.filter((quality) => yue2ModelInstalled(ditFile("yue2", quality)));
}

export function yue2SliderDir() {
  return resolve(paths.yue2Models, "sliders");
}

// slider-<id>.gguf is the particle slider, slider-<id>-lora.gguf its faster lora distill
export function yue2Sliders(): Yue2SliderEntry[] {
  const dir = yue2SliderDir();
  if (!existsSync(dir)) return [];
  const found = new Map<string, Yue2SliderEntry>();
  for (const file of readdirSync(dir)) {
    const m = /^slider-(.+?)(-lora)?\.gguf$/.exec(file);
    if (!m?.[1]) continue;
    const id = m[1];
    const entry = found.get(id) ?? { id, label: yue2SliderLabels[id] ?? id.replace(/(^|-)(\w)/g, (_, dash: string, c: string) => `${dash ? " " : ""}${c.toUpperCase()}`), full: false, fast: false };
    if (m[2]) entry.fast = true;
    else entry.full = true;
    found.set(id, entry);
  }
  const order = Object.keys(yue2SliderLabels);
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...found.values()].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
}

export function yue2SliderModel(id: string, mode: Yue2SliderMode) {
  const entry = yue2Sliders().find((s) => s.id === id);
  if (!entry) return null;
  const fast = mode === "fast" ? entry.fast : !entry.full;
  return fast ? `slider-${id}-lora` : `slider-${id}`;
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
    tokenizer: yue2ModelInstalled(yue2Files.tokenizer),
    sliders: yue2Sliders(),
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
