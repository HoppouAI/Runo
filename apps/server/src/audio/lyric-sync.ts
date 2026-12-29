import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { LyricSync, type Song } from "@runo/shared";
import { paths } from "../config";
import type { AceClient } from "../engine/client";
import { ensureLatent, type LatentDeps } from "../engine/yue2/latent";
import { ctcAlign } from "./lyric-ctc";

type AlignResult = { ok: boolean; error: string; lrc: string; dit_score: number; lm_score: number; lines: { text: string; start: number; end: number }[] };

export class LyricSyncError extends Error {}

const pending = new Map<string, Promise<LyricSync>>();

export function lyricSyncPath(id: string) {
  return resolve(paths.lyricsCache, `${id}.json`);
}

export async function readLyricSync(id: string): Promise<LyricSync | null> {
  const file = lyricSyncPath(id);
  if (!existsSync(file)) return null;
  try {
    return LyricSync.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return null;
  }
}

export async function removeLyricSync(id: string) {
  await rm(lyricSyncPath(id), { force: true });
}

export function syncSongLyrics(deps: LatentDeps, song: Song, fresh = false): Promise<LyricSync> {
  const inflight = pending.get(song.id);
  if (inflight) return inflight;
  const task = runAlign(deps, song, fresh).finally(() => pending.delete(song.id));
  pending.set(song.id, task);
  return task;
}

function alignRequest(song: Song) {
  let request: Record<string, unknown> = {};
  try {
    request = JSON.parse(song.requestJson || "{}") as Record<string, unknown>;
  } catch {
    request = {};
  }
  const lyrics = song.lyrics.trim() || typeof request.lyrics !== "string" ? song.lyrics : request.lyrics;
  const caption = typeof request.caption === "string" && request.caption.trim() ? request.caption : song.caption;
  return { ...request, lyrics, caption, vocal_language: request.vocal_language || song.vocalLanguage || "", task_type: "text2music" };
}

async function runAlign(deps: LatentDeps, song: Song, fresh: boolean): Promise<LyricSync> {
  const cached = fresh ? null : await readLyricSync(song.id);
  if (cached) return cached;
  if (song.instrumental || !song.lyrics.trim() || song.lyrics.trim() === "[Instrumental]") throw new LyricSyncError("This song has no lyrics to sync");
  const ctc = await ctcAlign(song, String(alignRequest(song).lyrics ?? song.lyrics)).catch(() => null);
  if (ctc) {
    await mkdir(paths.lyricsCache, { recursive: true });
    await writeFile(lyricSyncPath(song.id), JSON.stringify(ctc));
    return ctc;
  }
  const latent = await ensureLatent(deps, song).catch((err: unknown) => {
    throw new LyricSyncError(err instanceof Error ? err.message : "The song could not be encoded");
  });
  if (!latent) throw new LyricSyncError("This song has no saved latents, so its lyrics cannot be synced");
  const engine = deps.engine;
  const request = alignRequest(song);
  const align = async (client: AceClient) => {
    const jobId = await client.submitAlign(latent, request);
    const status = await client.wait(jobId);
    if (status !== "done") throw new LyricSyncError("The engine could not sync these lyrics, check the engine log");
    return client.resultJson<AlignResult>(jobId);
  };
  const model = (request as Record<string, unknown>).synth_model;
  const dit = typeof model === "string" && model ? model : undefined;
  const res = await engine.servers.use("lyrics", { dit }, align, async () => {
    if (!engine.canGenerate()) throw new LyricSyncError("Lyric sync needs the lyrics aligner, download it in Settings");
    if (!engine.isReady()) {
      await engine.start();
      if (!engine.isReady()) throw new LyricSyncError(engine.status().message || "The engine is not running");
    }
    engine.setBusy(true);
    try {
      return await align(engine.client);
    } finally {
      engine.setBusy(false);
    }
  });
  if (!res.ok || !res.lines.length) throw new LyricSyncError(res.error ? `The lyrics could not be synced (${res.error})` : "The lyrics could not be synced");
  const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;
  const lines = res.lines.map((l) => ({ text: l.text, start: round(l.start, 3), end: round(l.end, 3) }));
  const sync: LyricSync = { lines, lrc: res.lrc, ditScore: round(res.dit_score, 4), lmScore: round(res.lm_score, 4) };
  await mkdir(paths.lyricsCache, { recursive: true });
  await writeFile(lyricSyncPath(song.id), JSON.stringify(sync));
  return sync;
}
