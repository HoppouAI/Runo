import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Yue2Transcription, yue2Files, yue2SpellingVersion, type Yue2ScoreMode } from "@runo/shared";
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
    const saved = Yue2Transcription.parse(JSON.parse(await readFile(path, "utf8")));
    return saved.spelling >= yue2SpellingVersion ? saved : null;
  } catch {
    return null;
  }
}

type TranscribeOptions = { mode: Yue2ScoreMode; force?: boolean; timing?: boolean; signal?: AbortSignal; onProgress?: (p: Yue2Progress) => void };

// v9 codes keep the old file name so existing caches still hit
export function tokenCachePath(songId: string, model = "") {
  return resolve(paths.abcCache, model && model !== yue2Files.tokenizer ? `${songId}.tokens.${model}.json` : `${songId}.tokens.json`);
}

export async function tokenizeSong(client: Yue2Client, songId: string, opts: { model?: string; signal?: AbortSignal } = {}): Promise<number[]> {
  const file = tokenCachePath(songId, opts.model);
  if (existsSync(file)) {
    try {
      const codes = JSON.parse(await readFile(file, "utf8")) as unknown;
      if (Array.isArray(codes) && codes.length > 0) return codes as number[];
    } catch {
      await rm(file, { force: true });
    }
  }
  const id = await client.submitTokenize(await readFile(songMp3Path(songId)), opts.model);
  const { status, error } = await client.wait(id, { signal: opts.signal });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The source could not be tokenized, check the YuE2 log");
  const { codes } = await client.resultJson<{ codes: number[] }>(id);
  if (!codes?.length) throw new TranscribeError("The source came back with no audio tokens");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(file, JSON.stringify(codes));
  return codes;
}

export async function transcribeSong(client: Yue2Client, songId: string, opts: TranscribeOptions): Promise<Yue2Transcription> {
  const cached = opts.force ? null : await readCachedAbc(songId, opts.mode);
  // older caches were saved without the real bar times the reference clip needs
  if (cached && cached.abc && (!opts.timing || cached.playback?.measures.length)) return cached;
  const audio = await readFile(songMp3Path(songId));
  const id = await client.submitTranscribe(audio, opts.mode === "melody");
  const { status, error } = await client.wait(id, { signal: opts.signal, onProgress: opts.onProgress });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The melody could not be transcribed, check the YuE2 log");
  const result = { ...(await client.resultTranscription(id)), spelling: yue2SpellingVersion };
  if (!result.abc.trim()) throw new TranscribeError(result.abc_error || "No melody was found in the source, so there is nothing for YuE2 to sing");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(abcCachePath(songId, opts.mode), JSON.stringify(result));
  if (opts.mode === "melody") await rm(legacyPath(songId), { force: true });
  return result;
}
