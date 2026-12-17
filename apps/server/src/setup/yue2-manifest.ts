import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { ditFile, yue2BackboneFiles, yue2Bytes, yue2Files, yue2Qualities, type DownloadItem, type ModelQuality, type Yue2Backbone, type Yue2SetupModel } from "@runo/shared";
import { paths } from "../config";
import { runoBytes, runoInstalled, runoModelItem } from "./runo-manifest";

export function yue2ModelInstalled(name: string) {
  const file = [paths.commonModels, paths.yue2Models].map((dir) => resolve(dir, `${name}.gguf`)).find((path) => existsSync(path));
  if (!file) return false;
  const expected = yue2Bytes[name] ?? 0;
  const size = statSync(file).size;
  return expected > 0 ? size === expected : size > 0;
}

export function yue2ModelDirs() {
  return [paths.yue2Models, paths.commonModels].filter((dir) => existsSync(dir));
}

export function yue2InstalledQualities(): ModelQuality[] {
  return yue2Qualities.filter((quality) => yue2ModelInstalled(ditFile("yue2", quality)));
}

export function yue2Installed() {
  return {
    engine: runoInstalled(),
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
    lyricsAligner: yue2ModelInstalled(yue2Files.lyricsAligner),
  };
}

export function yue2Ready() {
  const installed = yue2Installed();
  return installed.engine && (installed.lm.length > 0 || installed.ftw) && installed.vae;
}

export function yue2HelpersReady() {
  const installed = yue2Installed();
  return installed.engine && (installed.transcriber || installed.transcriberRefined || installed.tokenizer || installed.tokenizerWannabe || installed.tokenizerFlash);
}

export function resolveYue2Model(quality: ModelQuality, backbone: Yue2Backbone = "stock") {
  if (backbone !== "stock" && yue2ModelInstalled(yue2BackboneFiles[backbone])) return yue2BackboneFiles[backbone];
  const wanted = ditFile("yue2", quality);
  if (yue2ModelInstalled(wanted)) return wanted;
  const installed = yue2InstalledQualities();
  const fallback = installed.includes("Q8_0") ? "Q8_0" : installed[0];
  if (fallback) return ditFile("yue2", fallback);
  return yue2ModelInstalled(yue2BackboneFiles.ftw) ? yue2BackboneFiles.ftw : wanted;
}

const yue2Paths = { "3b": "yue2/yue2-3b-q8_0.gguf", ftw: "yue2/yue2-ftw-4.6b-q8_0.gguf" } as const;

function commonItem(name: string, label: string) {
  return runoModelItem(`common/${name}.gguf`, label, paths.commonModels);
}

export function scoreHelperItems(tokenizer: string, tokenizerLabel: string): DownloadItem[] {
  const items: DownloadItem[] = [];
  if (!yue2ModelInstalled(yue2Files.transcriberRefined)) items.push(commonItem(yue2Files.transcriberRefined, "Melody transcriber"));
  if (!yue2ModelInstalled(tokenizer)) items.push(commonItem(tokenizer, tokenizerLabel));
  return [...items, ...lyricsAlignerItems()];
}

export function lyricsAlignerItems(): DownloadItem[] {
  return yue2ModelInstalled(yue2Files.lyricsAligner) ? [] : [commonItem(yue2Files.lyricsAligner, "Lyrics aligner")];
}

export function lyricsAlignerPath() {
  return yue2ModelInstalled(yue2Files.lyricsAligner) ? resolve(paths.commonModels, `${yue2Files.lyricsAligner}.gguf`) : null;
}

export function yue2Items(model: Yue2SetupModel): DownloadItem[] {
  const lm = yue2Paths[model].split("/")[1]!.replace(/\.gguf$/, "");
  const items: DownloadItem[] = [];
  if (!yue2ModelInstalled(lm)) items.push(runoModelItem(yue2Paths[model], model === "ftw" ? "YuE2 FTW 4.6B" : "YuE2 3B", paths.yue2Models));
  if (!yue2ModelInstalled(yue2Files.vae)) items.push(runoModelItem(`yue2/${yue2Files.vae}.gguf`, "YuE2 audio codec", paths.yue2Models));
  return [...items, ...scoreHelperItems(yue2Files.tokenizerWannabe, "Audio tokenizer")];
}

export function itemsGb(items: DownloadItem[]) {
  return Math.round((items.reduce((n, it) => n + (it.bytes || runoBytes(it.url.split("/resolve/main/")[1] ?? "")), 0) / 1e9) * 10) / 10;
}
