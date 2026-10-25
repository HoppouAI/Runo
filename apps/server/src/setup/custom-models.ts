import { readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { parseCustomLm, parseCustomModel, type CustomLm, type CustomModel } from "@opensuno/shared";
import { config } from "../config";

export function prettyModelName(stem: string) {
  return stem
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => (/^v\d/i.test(w) ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1)))
    .join(" ");
}

function localFiles() {
  try {
    return readdirSync(config.modelsDir);
  } catch {
    return [];
  }
}

function fileSize(file: string) {
  try {
    return statSync(resolve(config.modelsDir, file)).size;
  } catch {
    return 0;
  }
}

export function listCustomModels(names: Map<string, string> = new Map(), remote: string[] | null = null): CustomModel[] {
  const files = remote ?? localFiles();
  const out: CustomModel[] = [];
  for (const file of files) {
    const parsed = parseCustomModel(file);
    if (!parsed) continue;
    const { tier, stem, quality, turbo } = parsed;
    const named = names.get(`${stem}.safetensors`);
    out.push({
      file,
      name: named && named !== stem ? named : prettyModelName(stem),
      lora: stem,
      tier,
      quality,
      turbo,
      bytes: remote ? 0 : fileSize(file),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function findCustomModel(file: string, remote: string[] | null = null) {
  return listCustomModels(new Map(), remote).find((m) => m.file === file) ?? null;
}

export function listCustomLms(remote: string[] | null = null): CustomLm[] {
  const out: CustomLm[] = [];
  for (const file of remote ?? localFiles()) {
    const parsed = parseCustomLm(file);
    if (!parsed) continue;
    out.push({ file, name: prettyModelName(parsed.stem), size: parsed.size, quality: parsed.quality, bytes: remote ? 0 : fileSize(file) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function findCustomLm(file: string, remote: string[] | null = null) {
  if (!file) return null;
  return listCustomLms(remote).find((m) => m.file === file) ?? null;
}
