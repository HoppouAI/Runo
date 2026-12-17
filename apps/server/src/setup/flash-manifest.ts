import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { flashFiles, flashLmFile, flashLmModels, flashLmPrecisions, yue2Files, type DownloadItem, type FlashLmModel, type FlashLmPrecision } from "@runo/shared";
import { paths } from "../config";
import { runoInstalled, runoModelItem } from "./runo-manifest";
import { scoreHelperItems } from "./yue2-manifest";

export function flashModelInstalled(name: string, ext = "gguf") {
  const file = resolve(paths.flashModels, `${name}.${ext}`);
  return existsSync(file) && statSync(file).size > 0;
}

const audiotokLoraInstalled = () => flashModelInstalled(flashFiles.audiotokLora, "safetensors");

export function flashInstalledLm(model: FlashLmModel = "stock"): FlashLmPrecision[] {
  return flashLmPrecisions.filter((p) => flashModelInstalled(flashLmFile(model, p)));
}

export function flashInstalled() {
  return {
    engine: runoInstalled(),
    lm: flashInstalledLm(),
    models: Object.fromEntries(flashLmModels.map((m) => [m, flashInstalledLm(m)])),
    dit: flashModelInstalled(flashFiles.dit),
    decoder: flashModelInstalled(flashFiles.decoder),
    drafter: flashModelInstalled(flashFiles.drafter) || flashModelInstalled(`${flashFiles.drafter}-Q8_0`),
    translator: flashModelInstalled(flashFiles.translator),
    encoder: flashModelInstalled(flashFiles.encoder) || flashModelInstalled(flashFiles.encoderMs2),
    audiotok: (audiotokLoraInstalled() || flashModelInstalled(flashFiles.audiotokQ8) || flashModelInstalled(flashFiles.audiotok)) && flashModelInstalled(flashFiles.audiotokProjector),
    hissy: flashModelInstalled(flashFiles.hissy),
  };
}

export function flashReady() {
  const installed = flashInstalled();
  return installed.engine && installed.lm.length > 0 && installed.dit && installed.decoder;
}

const flashParts: [string, string][] = [
  [flashFiles.dit, "Flash music model"],
  [flashFiles.decoder, "Flash audio decoder"],
  [`${flashFiles.drafter}-Q8_0`, "Flash draft model"],
  [flashFiles.encoderMs2, "Flash song encoder"],
  [flashFiles.hissy, "Flash hiss filter"],
  [flashFiles.translator, "Flash latent translator"],
  [flashFiles.audiotokProjector, "Flash audio token projector"],
];

export function flashItems(bits: FlashLmPrecision): DownloadItem[] {
  const lm = flashFiles.lm[bits];
  const parts: [string, string][] = [[lm, `Flash composer, ${bits} bit`], ...flashParts];
  if (bits === "4" && !flashModelInstalled(flashFiles.audiotok)) parts.push([flashFiles.audiotokQ8, "Flash audio token composer, 8 bit"]);
  const items = parts.filter(([name]) => !flashModelInstalled(name)).map(([name, label]) => runoModelItem(`flash/${name}.gguf`, label, paths.flashModels));
  if (!audiotokLoraInstalled()) items.push(runoModelItem(`flash/${flashFiles.audiotokLora}.safetensors`, "Flash audio token add-on", paths.flashModels));
  return [...items, ...scoreHelperItems(yue2Files.tokenizerFlash, "Flash audio tokenizer")];
}
