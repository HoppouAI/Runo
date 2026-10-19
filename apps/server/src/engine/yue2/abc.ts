import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Yue2Transcription, type Yue2ScoreMode } from "@opensuno/shared";
import { paths } from "../../config";
import { songMp3Path } from "../../audio/files";
import type { Yue2Client, Yue2Progress } from "./client";

export class TranscribeError extends Error {}

export function abcCachePath(songId: string, mode: Yue2ScoreMode) {
  return resolve(paths.abcCache, `${songId}.${mode}.json`);
}

const legacyPath = (songId: string) => resolve(paths.abcCache, `${songId}.json`);

export async function readCachedAbc(songId: string, mode: Yue2ScoreMode): Promise<Yue2Transcription | null> {
  const file = abcCachePath(songId, mode);
  const path = existsSync(file) ? file : mode === "melody" && existsSync(legacyPath(songId)) ? legacyPath(songId) : null;
  if (!path) return null;
  try {
    return Yue2Transcription.parse(JSON.parse(await readFile(path, "utf8")));
  } catch {
    return null;
  }
}

type TranscribeOptions = { mode: Yue2ScoreMode; force?: boolean; signal?: AbortSignal; onProgress?: (p: Yue2Progress) => void };

export async function transcribeSong(client: Yue2Client, songId: string, opts: TranscribeOptions): Promise<Yue2Transcription> {
  const cached = opts.force ? null : await readCachedAbc(songId, opts.mode);
  if (cached && cached.abc) return cached;
  const audio = await readFile(songMp3Path(songId));
  const id = await client.submitTranscribe(audio, opts.mode === "melody");
  const { status, error } = await client.wait(id, { signal: opts.signal, onProgress: opts.onProgress });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The melody could not be transcribed, check the YuE2 log");
  const result = await client.resultTranscription(id);
  if (!result.abc.trim()) throw new TranscribeError(result.abc_error || "No melody was found in the source, so there is nothing for YuE2 to sing");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(abcCachePath(songId, opts.mode), JSON.stringify(result));
  if (opts.mode === "melody") await rm(legacyPath(songId), { force: true });
  return result;
}
