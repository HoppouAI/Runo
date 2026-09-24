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

export function listCustomModels(names: Map<string, string> = new Map()): CustomModel[] {
  let files: string[];
  try {
    files = readdirSync(config.modelsDir);
  } catch {
    return [];
  }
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
      bytes: statSync(resolve(config.modelsDir, file)).size,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function findCustomModel(file: string) {
  return listCustomModels().find((m) => m.file === file) ?? null;
}
