import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { paths } from "../config";

const onWindows = process.platform === "win32";

export function runoBinary() {
  return resolve(paths.runoEngine, onWindows ? "runo-server.exe" : "runo-server");
}

export function runoInstalled() {
  return existsSync(runoBinary());
}

export function unifiedEngines() {
  return process.env.RUNO_SPLIT_ENGINES !== "1" && runoInstalled();
}
