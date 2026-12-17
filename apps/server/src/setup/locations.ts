import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { copyFile, readdir, rename, stat, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, resolve, sep } from "node:path";
import type { LocationKey, LocationsPatch, StorageDrive, StorageLocation } from "@runo/shared";
import { config, folderPath, folderSources, foldersFile, readSavedFolders } from "../config";

const configKey: Record<LocationKey, "modelsDir" | "songsDir" | "adaptersDir" | "assistModelsDir" | "whisperModelsDir"> = {
  models: "modelsDir",
  songs: "songsDir",
  adapters: "adaptersDir",
  assist: "assistModelsDir",
  whisper: "whisperModelsDir",
};

const labels: Record<LocationKey, { label: string; body: string }> = {
  models: { label: "Sound models", body: "The model, composer, text encoder and VAE files the engine loads" },
  songs: { label: "Songs", body: "Your songs and the files that keep them editable, moved over when you switch" },
  adapters: { label: "LoRAs", body: "Style adapters, including anything you merge in the LoRA Lab" },
  assist: { label: "Writing helpers", body: "Local language models for the lyric and style helpers" },
  whisper: { label: "Whisper", body: "Transcription models and the voice detector" },
};

export class LocationError extends Error {}

const win = process.platform === "win32";
const realFs = new Set(["ext2", "ext3", "ext4", "xfs", "btrfs", "zfs", "f2fs", "jfs", "reiserfs", "bcachefs", "ntfs", "ntfs3", "fuseblk", "exfat", "vfat", "apfs", "hfs", "nfs", "nfs4", "cifs", "smb3", "9p", "virtiofs"]);
const hiddenMounts = /^\/(boot|proc|sys|dev|run|snap|var\/lib\/(docker|containers|snapd)|efi)(\/|$)/;

const inside = (path: string, root: string) => {
  const a = win ? path.toLowerCase() : path;
  const b = win ? root.toLowerCase() : root;
  return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep);
};

function mountPoints() {
  if (process.platform === "darwin") return ["/", ...readdirSafe("/Volumes").map((v) => join("/Volumes", v))];
  try {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const line of readFileSync("/proc/mounts", "utf8").split("\n")) {
      const [device, raw, type] = line.split(" ");
      if (!device || !raw || !type || !realFs.has(type)) continue;
      const mount = raw.replace(/\\040/g, " ");
      if (hiddenMounts.test(mount) || seen.has(device)) continue;
      seen.add(device);
      out.push(mount);
    }
    return out.length ? out : ["/"];
  } catch {
    return ["/"];
  }
}

function readdirSafe(dir: string) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

function writable(dir: string) {
  try {
    accessSync(dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function driveInfo(root: string): StorageDrive | null {
  try {
    const s = statfsSync(root);
    const total = s.blocks * s.bsize;
    if (!total) return null;
    return { root, base: root, freeGb: Math.round(((s.bavail * s.bsize) / 1e9) * 10) / 10, totalGb: Math.round((total / 1e9) * 10) / 10 };
  } catch {
    return null;
  }
}

export function listDrives(): StorageDrive[] {
  const home = homedir();
  const roots = win ? [..."CDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => `${l}:\\`).filter((r) => existsSync(r)) : mountPoints();
  const drives = roots.map(driveInfo).filter((d): d is StorageDrive => !!d);
  const homeDrive = win ? null : drives.filter((d) => inside(home, d.root)).sort((a, b) => b.root.length - a.root.length)[0];
  if (homeDrive) homeDrive.base = home;
  const used = new Set(Object.values(configKey).map((k) => config[k]));
  return drives.filter((d) => writable(d.base) || [...used].some((p) => inside(p, d.root)));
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
  if (!isAbsolute(raw)) throw new LocationError(`${labels[key].label}: use a full path like ${win ? `C:\\Runo\\${key}` : `${homedir()}/Runo/${key}`}`);
  const dir = resolve(raw);
  try {
    mkdirSync(dir, { recursive: true });
    if (!statSync(dir).isDirectory()) throw new Error();
  } catch {
    throw new LocationError(`${labels[key].label}: ${dir} is not a folder Runo can write to`);
  }
  return dir;
}

export async function copySongs(raw: string) {
  const from = config.songsDir;
  const to = checkFolder("songs", raw);
  if (win ? to.toLowerCase() === from.toLowerCase() : to === from) return [];
  const names = (await readdir(from, { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile() && !e.name.endsWith(".part")).map((e) => e.name);
  for (const name of names) {
    const src = join(from, name);
    const dest = join(to, name);
    const size = (await stat(src)).size;
    if ((await stat(dest).catch(() => null))?.size === size) continue;
    await copyFile(src, `${dest}.part`);
    if ((await stat(`${dest}.part`)).size !== size) throw new LocationError(`Songs: copying ${name} came out the wrong size, nothing was switched`);
    await rename(`${dest}.part`, dest);
  }
  return names.map((name) => join(from, name));
}

export async function removeOld(files: string[]) {
  for (const file of files) await unlink(file).catch(() => undefined);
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
