import { existsSync, statSync } from "node:fs";
import { mkdir, readdir, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { paths } from "../config";
import { stillVideo } from "./ffmpeg";

const keepMs = 14 * 24 * 3600 * 1000;
const making = new Map<string, Promise<string>>();
let line: Promise<unknown> = Promise.resolve();

export type ShareVideoWish = { songId: string; version: string; audio: string; seconds: number; picture: () => Promise<Buffer> };

function fileFor({ songId, version, audio }: ShareVideoWish) {
  const heard = Math.round(statSync(audio).mtimeMs).toString(36);
  return resolve(paths.shareVideos, `${songId}-${version}-${heard}.mp4`);
}

async function sweep(keep: string, songId: string) {
  const now = Date.now();
  for (const name of await readdir(paths.shareVideos).catch(() => [] as string[])) {
    const file = resolve(paths.shareVideos, name);
    if (file === keep) continue;
    const info = await stat(file).catch(() => null);
    if (info && (name.startsWith(`${songId}-`) || now - info.mtimeMs > keepMs)) await rm(file, { force: true }).catch(() => undefined);
  }
}

async function build(wish: ShareVideoWish, file: string) {
  await mkdir(paths.shareVideos, { recursive: true });
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const card = resolve(paths.tmp, `share-${tag}.png`);
  const part = resolve(paths.shareVideos, `${tag}.part`);
  try {
    await writeFile(card, await wish.picture());
    await stillVideo(card, wish.audio, part, wish.seconds);
    await rename(part, file);
  } finally {
    await Promise.all([rm(card, { force: true }), rm(part, { force: true })]);
  }
  void sweep(file, wish.songId);
  return file;
}

export function readyShareVideo(wish: ShareVideoWish) {
  const file = fileFor(wish);
  return existsSync(file) ? file : null;
}

export function shareVideo(wish: ShareVideoWish): Promise<string> {
  const file = fileFor(wish);
  if (existsSync(file)) {
    const now = new Date();
    return utimes(file, now, now).then(() => file, () => file);
  }
  const busy = making.get(file);
  if (busy) return busy;
  const task = line.then(() => build(wish, file));
  line = task.catch(() => undefined);
  making.set(file, task);
  void task.catch(() => undefined).finally(() => making.delete(file));
  return task;
}

export async function removeShareVideos(songId: string) {
  await Promise.allSettled([...making].filter(([file]) => basename(file).startsWith(`${songId}-`)).map(([, task]) => task));
  for (const name of await readdir(paths.shareVideos).catch(() => [] as string[])) {
    if (name.startsWith(`${songId}-`)) await rm(resolve(paths.shareVideos, name), { force: true }).catch(() => undefined);
  }
}
