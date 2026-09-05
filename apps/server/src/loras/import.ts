import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import { unzipSync } from "fflate";
import { config } from "../config";

export class LoraImportError extends Error {}

export function safeLoraName(raw: string, fallback = "lora") {
  const cleaned = basename(raw)
    .replace(/[^A-Za-z0-9._ ()-]/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+/, "")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

function freePath(dir: string, name: string, isFile = true) {
  const ext = isFile ? extname(name) : "";
  const stem = ext ? name.slice(0, -ext.length) : name;
  let candidate = resolve(dir, name);
  for (let i = 2; existsSync(candidate); i++) candidate = resolve(dir, `${stem} (${i})${ext}`);
  return candidate;
}

function moveFile(from: string, to: string) {
  try {
    renameSync(from, to);
  } catch {
    copyFileSync(from, to);
    unlinkSync(from);
  }
}

export function importSafetensors(tmp: string, originalName: string) {
  mkdirSync(config.adaptersDir, { recursive: true });
  const name = safeLoraName(originalName.toLowerCase().endsWith(".safetensors") ? originalName : `${originalName}.safetensors`);
  const dest = freePath(config.adaptersDir, name);
  moveFile(tmp, dest);
  return basename(dest);
}

export function importZip(tmp: string, originalName: string) {
  mkdirSync(config.adaptersDir, { recursive: true });
  const entries = unzipSync(new Uint8Array(readFileSync(tmp)));
  unlinkSync(tmp);
  const names = Object.keys(entries).filter((n) => !n.endsWith("/"));
  const data = (n: string) => entries[n] ?? new Uint8Array();
  const model = names.find((n) => basename(n) === "adapter_model.safetensors");
  if (model) {
    const inner = model.slice(0, model.length - "adapter_model.safetensors".length);
    const folderName = safeLoraName(basename(inner.replace(/\/$/, "")) || originalName.replace(/\.zip$/i, ""));
    const folder = freePath(config.adaptersDir, folderName, false);
    mkdirSync(folder, { recursive: true });
    writeFileSync(resolve(folder, "adapter_model.safetensors"), data(model));
    const cfg = names.find((n) => n === `${inner}adapter_config.json`);
    if (cfg) writeFileSync(resolve(folder, "adapter_config.json"), data(cfg));
    return [basename(folder)];
  }
  const loose = names.filter((n) => n.toLowerCase().endsWith(".safetensors"));
  if (loose.length === 0) throw new LoraImportError("That zip has no .safetensors file inside");
  return loose.map((n) => {
    const dest = freePath(config.adaptersDir, safeLoraName(basename(n)));
    writeFileSync(dest, data(n));
    return basename(dest);
  });
}

export function importUpload(tmp: string, originalName: string) {
  const ext = extname(originalName).toLowerCase();
  if (ext === ".safetensors") return [importSafetensors(tmp, originalName)];
  if (ext === ".zip") return importZip(tmp, originalName);
  unlinkSync(tmp);
  throw new LoraImportError("Pick a .safetensors file or a zip of a LoRA folder");
}
