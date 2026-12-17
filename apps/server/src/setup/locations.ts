import { existsSync, mkdirSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, parse, resolve } from "node:path";
import type { LocationKey, LocationsPatch, StorageDrive, StorageLocation } from "@runo/shared";
import { config, folderPath, folderSources, foldersFile, readSavedFolders } from "../config";

const configKey: Record<LocationKey, "modelsDir" | "adaptersDir" | "assistModelsDir" | "whisperModelsDir"> = {
  models: "modelsDir",
  adapters: "adaptersDir",
  assist: "assistModelsDir",
  whisper: "whisperModelsDir",
};

const labels: Record<LocationKey, { label: string; body: string }> = {
  models: { label: "Sound models", body: "The model, composer, text encoder and VAE files the engine loads" },
  adapters: { label: "LoRAs", body: "Style adapters, including anything you merge in the LoRA Lab" },
  assist: { label: "Writing helpers", body: "Local language models for the lyric and style helpers" },
  whisper: { label: "Whisper", body: "Transcription models and the voice detector" },
};

export class LocationError extends Error {}

function driveInfo(root: string): StorageDrive | null {
  try {
    const s = statfsSync(root);
    const total = s.blocks * s.bsize;
    if (!total) return null;
    return { root, freeGb: Math.round(((s.bavail * s.bsize) / 1e9) * 10) / 10, totalGb: Math.round((total / 1e9) * 10) / 10 };
  } catch {
    return null;
  }
}

export function listDrives(): StorageDrive[] {
  const roots = process.platform === "win32" ? [..."CDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => `${l}:\\`).filter((r) => existsSync(r)) : [...new Set(["/", parse(config.modelsDir).root, homedir()])];
  return roots.map(driveInfo).filter((d): d is StorageDrive => !!d);
}

export function listLocations(): StorageLocation[] {
  const saved = readSavedFolders();
  return (Object.keys(folderSources) as LocationKey[]).map((key) => ({
    key,
    ...labels[key],
    path: config[configKey[key]],
    defaultPath: resolve(folderSources[key].fallback),
    custom: !!saved[key],
    locked: process.env[folderSources[key].env] !== undefined,
  }));
}

function checkFolder(key: LocationKey, raw: string) {
  if (!isAbsolute(raw)) throw new LocationError(`${labels[key].label}: use a full path like C:\\Runo\\${key}`);
  const dir = resolve(raw);
  try {
    mkdirSync(dir, { recursive: true });
    if (!statSync(dir).isDirectory()) throw new Error();
  } catch {
    throw new LocationError(`${labels[key].label}: ${dir} is not a folder Runo can write to`);
  }
  return dir;
}

export function applyLocations(patch: LocationsPatch): { changed: LocationKey[] } {
  const saved = readSavedFolders();
  const next = { ...saved };
  const changed: LocationKey[] = [];
  for (const key of Object.keys(patch) as LocationKey[]) {
    const raw = patch[key];
    if (raw === undefined) continue;
    if (process.env[folderSources[key].env] !== undefined) throw new LocationError(`${labels[key].label} is set by the ${folderSources[key].env} environment variable, change it there`);
    if (raw === "") delete next[key];
    else next[key] = checkFolder(key, raw);
  }
  writeFileSync(foldersFile, `${JSON.stringify(next, null, 2)}\n`);
  for (const key of Object.keys(folderSources) as LocationKey[]) {
    const dir = folderPath(key, next);
    if (dir === config[configKey[key]]) continue;
    mkdirSync(dir, { recursive: true });
    config[configKey[key]] = dir;
    changed.push(key);
  }
  return { changed };
}
