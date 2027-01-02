import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { NoteGrid, Yue2Transcription, yue2Files, yue2SpellingVersion, type Yue2ScoreMode } from "@runo/shared";
import { paths } from "../../config";
import { songMp3Path } from "../../audio/files";
import type { Yue2Client, Yue2Progress } from "./client";
import { setTempo } from "./arrange";

export class TranscribeError extends Error {}

export function abcCachePath(songId: string, mode: Yue2ScoreMode) {
  return resolve(paths.abcCache, `${songId}.${mode}.json`);
}

const legacyPath = (songId: string) => resolve(paths.abcCache, `${songId}.json`);
const noteGridPath = (songId: string) => resolve(paths.abcCache, `${songId}.grid.json`);

export async function saveNoteGrid(songId: string, grid: NoteGrid) {
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(noteGridPath(songId), JSON.stringify(grid));
}

const readNoteGrid = (songId: string) => readFile(noteGridPath(songId), "utf8").then((text) => NoteGrid.parse(JSON.parse(text)), () => null);

export async function readCachedAbc(songId: string, mode: Yue2ScoreMode, model = ""): Promise<Yue2Transcription | null> {
  const file = abcCachePath(songId, mode);
  const path = existsSync(file) ? file : mode === "melody" && existsSync(legacyPath(songId)) ? legacyPath(songId) : null;
  if (!path) return null;
  try {
    const saved = Yue2Transcription.parse(JSON.parse(await readFile(path, "utf8")));
    if (model && saved.transcriber !== model) return null;
    return saved.spelling >= yue2SpellingVersion ? gridTempo(saved) : null;
  } catch {
    return null;
  }
}

export function barGridTempo(t: Yue2Transcription) {
  const meter = /^M:\s*(\d+)\/(\d+)/m.exec(t.abc);
  const bars = (t.playback?.measures ?? []).map((m) => m.end - m.start).filter((s) => s > 0.2 && s < 10);
  if (!meter || bars.length < 8) return null;
  const sorted = [...bars].sort((a, b) => a - b);
  const bar = sorted[Math.floor(sorted.length / 2)] as number;
  return (60 * ((Number(meter[1]) * 4) / Number(meter[2]))) / bar;
}

function gridTempo(t: Yue2Transcription): Yue2Transcription {
  const grid = barGridTempo(t);
  const header = Number(/^Q:\s*1\/4\s*=\s*(\d+(?:\.\d+)?)/m.exec(t.abc)?.[1] ?? 0);
  if (!grid || !header || Math.abs(header / grid - 1) <= 0.03) return t;
  return { ...t, abc: setTempo(t.abc, Math.round(grid)) };
}

const keyNames: Record<string, string> = { "": "major", maj: "major", major: "major", m: "minor", min: "minor", minor: "minor", dor: "dorian", phr: "phrygian", lyd: "lydian", mix: "mixolydian", loc: "locrian", aeo: "minor", ion: "major" };

export function scoreFeel(abc: string) {
  const bpm = Number(/^Q:\s*1\/4\s*=\s*(\d+(?:\.\d+)?)/m.exec(abc)?.[1] ?? 0);
  const key = /^K:\s*([A-G][#b]?)\s*([A-Za-z]*)/m.exec(abc);
  const mode = key ? keyNames[(key[2] ?? "").toLowerCase().slice(0, 5)] ?? keyNames[(key[2] ?? "").toLowerCase().slice(0, 3)] : undefined;
  const meter = /^M:\s*(\d+\/\d+)/m.exec(abc)?.[1] ?? "";
  return { bpm: Math.round(bpm), keyscale: key && mode ? `${key[1]} ${mode}` : "", meter };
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
  const model = client.transcriberModel();
  const cached = opts.force ? null : await readCachedAbc(songId, opts.mode, model);
  // older caches were saved without the real bar times the reference clip needs
  if (cached && cached.abc && (!opts.timing || cached.playback?.measures.length)) return cached;
  const audio = await readFile(songMp3Path(songId));
  const id = await client.submitTranscribe(audio, opts.mode === "melody", model, await readNoteGrid(songId));
  const { status, error } = await client.wait(id, { signal: opts.signal, onProgress: opts.onProgress });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The melody could not be transcribed, check the YuE2 log");
  const result = { ...(await client.resultTranscription(id)), spelling: yue2SpellingVersion, transcriber: model || yue2Files.transcriber };
  if (!result.abc.trim()) throw new TranscribeError(result.abc_error || "No melody was found in the source, so there is nothing for YuE2 to sing");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(abcCachePath(songId, opts.mode), JSON.stringify(result));
  if (opts.mode === "melody") await rm(legacyPath(songId), { force: true });
  return gridTempo(result);
}
