import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { flashFiles, flashLmFile, flashLmModels, flashLmPrecisions, type FlashLmModel, type FlashLmPrecision } from "@runo/shared";
import { paths } from "../config";
import { unifiedEngines } from "./runo-manifest";

const onWindows = process.platform === "win32";

export function flashBinary() {
  return resolve(paths.flashEngine, onWindows ? "flash-server.exe" : "flash-server");
}

export function flashEngineInstalled() {
  if (unifiedEngines()) return true;
  if (!existsSync(flashBinary())) return false;
  if (onWindows) return true;
  return readdirSync(paths.flashEngine).length > 0;
}

export function flashModelInstalled(name: string) {
  const file = resolve(paths.flashModels, `${name}.gguf`);
  return existsSync(file) && statSync(file).size > 0;
}

export function flashInstalledLm(model: FlashLmModel = "stock"): FlashLmPrecision[] {
  return flashLmPrecisions.filter((p) => flashModelInstalled(flashLmFile(model, p)));
}

export function flashInstalled() {
  return {
    engine: flashEngineInstalled(),
    lm: flashInstalledLm(),
    models: Object.fromEntries(flashLmModels.map((m) => [m, flashInstalledLm(m)])),
    dit: flashModelInstalled(flashFiles.dit),
    decoder: flashModelInstalled(flashFiles.decoder),
    drafter: flashModelInstalled(flashFiles.drafter) || flashModelInstalled(`${flashFiles.drafter}-Q8_0`),
    translator: flashModelInstalled(flashFiles.translator),
    encoder: flashModelInstalled(flashFiles.encoder),
    audiotok: flashModelInstalled(flashFiles.audiotok) && flashModelInstalled(flashFiles.audiotokProjector),
  };
}

export function flashReady() {
  const installed = flashInstalled();
  return installed.engine && installed.lm.length > 0 && installed.dit && installed.decoder;
}
