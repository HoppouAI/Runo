import { createReadStream, createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import type { StudioPluginUpload } from "@runo/shared";
import { paths } from "../../config";
import { newId } from "../../db/database";
import { ownFolder } from "./folders";
import { pluginLibrary } from "./library";

const badPart = /[<>:"\\|?*]|[. ]$|^$/;
const tidy = (part: string) => !badPart.test(part) && [...part].every((c) => c.charCodeAt(0) > 31);

export function pluginNameOf(files: string[]) {
  const split = files.map((f) => f.split("/"));
  const name = split[0]?.[0] ?? "";
  const fits = /\.vst3$/i.test(name) && split.every((parts) => parts[0] === name && parts.every(tidy)) && (files.length === 1 || split.every((parts) => parts.length > 1)) && new Set(files.map((f) => f.toLowerCase())).size === files.length;
  return fits ? name : null;
}

export async function addPluginFiles(name: string, files: StudioPluginUpload["files"], packed: { path: string; size: number }) {
  if (files.reduce((sum, f) => sum + f.size, 0) !== packed.size) throw new Error("Some of that plugin is missing, try again");
  const waiting = resolve(paths.tmp, "studio-plugins", newId());
  const place = resolve(ownFolder, name);
  mkdirSync(waiting, { recursive: true });
  mkdirSync(ownFolder, { recursive: true });
  try {
    let start = 0;
    for (const { path, size } of files) {
      const to = resolve(waiting, path);
      mkdirSync(dirname(to), { recursive: true });
      if (size === 0) writeFileSync(to, "");
      else await pipeline(createReadStream(packed.path, { start, end: start + size - 1 }), createWriteStream(to));
      start += size;
    }
    pluginLibrary().release();
    try {
      await rm(place, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      throw new Error(`${name} is open right now. Close its window and try again`);
    }
    await rename(resolve(waiting, name), place);
    void pluginLibrary()
      .refresh(true)
      .then(() => (pluginLibrary().brokenIn(place) ? rm(place, { recursive: true, force: true }) : undefined))
      .catch(() => undefined);
  } finally {
    await Promise.all([waiting, packed.path].map((path) => rm(path, { recursive: true, force: true })));
  }
}
