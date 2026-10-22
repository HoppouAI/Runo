import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Yue2Transcription } from "@opensuno/shared";
import { paths } from "../../config";
import { songMp3Path } from "../../audio/files";
import type { Yue2Client, Yue2Progress } from "./client";

export class TranscribeError extends Error {}

export function abcCachePath(songId: string) {
  return resolve(paths.abcCache, `${songId}.json`);
}

export async function readCachedAbc(songId: string): Promise<Yue2Transcription | null> {
  const file = abcCachePath(songId);
  if (!existsSync(file)) return null;
  try {
    return Yue2Transcription.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return null;
  }
}

export async function removeCachedAbc(songId: string) {
  await rm(abcCachePath(songId), { force: true });
}

export async function transcribeSong(client: Yue2Client, songId: string, opts: { signal?: AbortSignal; onProgress?: (p: Yue2Progress) => void } = {}): Promise<Yue2Transcription> {
  const cached = await readCachedAbc(songId);
  if (cached && cached.abc) return cached;
  const audio = await readFile(songMp3Path(songId));
  const id = await client.submitTranscribe(audio, true);
  const { status, error } = await client.wait(id, { signal: opts.signal, onProgress: opts.onProgress });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The melody could not be transcribed, check the YuE2 log");
  const result = await client.resultTranscription(id);
  if (!result.abc.trim()) throw new TranscribeError(result.abc_error || "No melody was found in the source, so there is nothing for YuE2 to sing");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(abcCachePath(songId), JSON.stringify(result));
  return result;
}
