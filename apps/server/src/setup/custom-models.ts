import { readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { aceTiers, customModelPattern, tierInfo, type CustomModel, type ModelQuality } from "@opensuno/shared";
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
    const m = file.match(customModelPattern);
    if (!m) continue;
    const tier = aceTiers.find((t) => tierInfo[t].dit === m[1]);
    if (!tier) continue;
    const stem = m[2]!;
    const named = names.get(`${stem}.safetensors`);
    out.push({
      file,
      name: named && named !== stem ? named : prettyModelName(stem),
      lora: stem,
      tier,
      quality: m[3] as ModelQuality,
      bytes: remote ? 0 : fileSize(file),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function findCustomModel(file: string, remote: string[] | null = null) {
  return listCustomModels(new Map(), remote).find((m) => m.file === file) ?? null;
}
