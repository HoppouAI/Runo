import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename, rm, stat, utimes } from "node:fs/promises";
import { resolve } from "node:path";
import { f32ToFlacFile, toF32Pcm48k } from "../audio/ffmpeg";
import { paths } from "../config";
import { bytes, floats } from "./floats";
import { finerPasses, type SeparationPlan, type SplitCare } from "./separate";

export type Pulled = { stem: Float32Array; wet: Float32Array };

const keepDays = 14;
const keepBytes = 4 * 1024 ** 3;
const files = (key: string) => ({ stem: resolve(paths.stemCache, `${key}.flac`), wet: resolve(paths.stemCache, `${key}.wet.flac`) });

function wetFrom(plan: SeparationPlan): "stem" | "input" | "file" {
  const wet = plan.outputs[1];
  if (!wet) return "stem";
  return wet.from.length === 1 && wet.from[0] === "mix" ? "input" : "file";
}

export function stemKey(plan: SeparationPlan, full: Float32Array, { fast = false, quality }: SplitCare) {
  const recipe = JSON.stringify([1, plan.steps.map((s) => ({ ...s, ...finerPasses(s.model, quality) })), plan.outputs.map((o) => o.from), fast]);
  return createHash("sha256").update(recipe).update(bytes(full)).digest("hex").slice(0, 40);
}

export async function cachedStem(key: string, plan: SeparationPlan, full: Float32Array): Promise<Pulled | null> {
  const at = files(key);
  const kind = wetFrom(plan);
  const used = kind === "file" ? [at.stem, at.wet] : [at.stem];
  if (!used.every((f) => existsSync(f))) return null;
  try {
    const [stem, wet] = await Promise.all(used.map(async (f) => floats(await toF32Pcm48k(f))));
    if (!stem || stem.length !== full.length || (wet && wet.length !== full.length)) return null;
    const now = new Date();
    await Promise.all(used.map((f) => utimes(f, now, now)));
    return { stem, wet: wet ?? (kind === "input" ? full : stem) };
  } catch {
    return null;
  }
}

export async function keepStem(key: string, plan: SeparationPlan, { stem, wet }: Pulled) {
  await mkdir(paths.stemCache, { recursive: true });
  const at = files(key);
  const save = async (sound: Float32Array, dest: string) => {
    const part = dest.replace(/\.flac$/, ".part.flac");
    try {
      await f32ToFlacFile(bytes(sound), part);
      await rename(part, dest);
    } finally {
      await rm(part, { force: true });
    }
  };
  await Promise.all([save(stem, at.stem), ...(wetFrom(plan) === "file" ? [save(wet, at.wet)] : [])]);
  await trimStems();
}

export async function trimStems() {
  const names = await readdir(paths.stemCache).catch(() => [] as string[]);
  const found = await Promise.all(names.map(async (name) => ({ path: resolve(paths.stemCache, name), info: await stat(resolve(paths.stemCache, name)).catch(() => null) })));
  let total = 0;
  for (const { path, info } of found.sort((a, b) => (b.info?.mtimeMs ?? 0) - (a.info?.mtimeMs ?? 0))) {
    if (!info) continue;
    total += info.size;
    if (total > keepBytes || Date.now() - info.mtimeMs > keepDays * 86_400_000) await rm(path, { force: true });
  }
}
