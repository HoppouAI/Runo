import { existsSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { assistFileName, assistModels, whisperModels, whisperVad } from "@opensuno/shared";
import { config } from "../config";

export function relocateLocalModels() {
  for (const info of assistModels) {
    for (const quality of info.qualities) move(assistFileName(info.id, quality), config.assistModelsDir);
  }
  for (const model of whisperModels) move(model.file, config.whisperModelsDir);
  move(whisperVad.file, config.whisperModelsDir);
}

function move(file: string, dir: string) {
  for (const name of [file, `${file}.part`]) {
    const source = resolve(config.modelsDir, name);
    const target = resolve(dir, name);
    if (!existsSync(source) || existsSync(target)) continue;
    renameSync(source, target);
  }
}