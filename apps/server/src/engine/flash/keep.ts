import { existsSync, statSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { flashKeepLimits, isTagLine, latentReady, mashupLyrics, type FlashKeep, type Song } from "@runo/shared";
import { paths } from "../../config";
import { lyricsAlignerPath } from "../../setup/yue2-manifest";
import { latentFrameBytes, latentHz, songMasterPath, songMp3Path, songSourcePath } from "../../audio/files";
import { crossfadeOnto, dropWavStart, loudestStart, measureLoudness, f32ToWav, toF32Pcm48k, toFlac48k, toWav48k, wavToF32 } from "../../audio/ffmpeg";
import { readLyricSync, syncSongLyrics } from "../../audio/lyric-sync";
import { hasSungLyrics } from "../../audio/sections";
import type { PipelineDeps } from "../pipeline";
import { TranscribeError } from "../yue2/abc";
import { claimYue2, flashTokenizerModel } from "../yue2/run";
import type { FlashClient } from "./client";

export type Kept = { mode: FlashKeep["mode"]; songId: string; start: number; end: number; from: number; tokens: number[]; yue: number[]; lyrics: string; add: number; reference: number[] };

type Heard = { size: number; model: string; tokens: number[] };

export type FlashHear = { client: FlashClient; version: string };

const heardPath = (songId: string) => resolve(paths.abcCache, `${songId}.keep.json`);
const latentPath = (songId: string) => resolve(paths.abcCache, `${songId}.keep.yue2.bin`);
const flashLatentPath = (songId: string, size: number) => resolve(paths.abcCache, `${songId}.keep.flash.${size}.bin`);
const flashFrameBytes = 128 * 4;
const frame = (seconds: number) => Math.round(seconds * latentHz) / latentHz;
const rounded = (bytes: Buffer) => Array.from(new Float32Array(Uint8Array.from(bytes).buffer), (v) => Math.round(v * 1e5) / 1e5);

async function ownCodes(song: Song) {
  if (song.modelTier !== "flash") return null;
  try {
    const codes = JSON.parse(await readFile(`${songMasterPath(song.id)}.codes.json`, "utf8")) as number[];
    return Array.isArray(codes) && Math.abs(codes.length / latentHz - song.duration) < 1 ? codes : null;
  } catch {
    return null;
  }
}

export const songWords = (song: Song) => (song.instrumental ? "[Instrumental]" : song.lyrics.trim());

export async function flashSongTokens(song: Song, hear: FlashHear, say: (detail: string) => void, signal: AbortSignal) {
  const file = songSourcePath(song.id);
  const size = statSync(file).size;
  const model = `audiotok.${hear.version}`;
  if (existsSync(heardPath(song.id))) {
    try {
      const saved = JSON.parse(await readFile(heardPath(song.id), "utf8")) as Heard;
      if (saved.size === size && saved.model === model && saved.tokens.length > 0) return saved.tokens;
    } catch {
      await rm(heardPath(song.id), { force: true });
    }
  }
  let tokens = await ownCodes(song);
  if (!tokens) {
    const latent = await songLatent(song.id, hear.client, say, signal);
    say("Listening to the song");
    tokens = await hear.client.tokenize(latent, song.caption.trim(), songWords(song), signal);
    if (!tokens.length) throw new TranscribeError("Flash heard no audio tokens in the song");
  }
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(heardPath(song.id), JSON.stringify({ size, model, tokens } satisfies Heard));
  return tokens;
}

async function listen(deps: PipelineDeps, song: Song, say: (detail: string) => void, signal: AbortSignal, encoder: boolean, hear?: FlashHear) {
  if (hear && encoder) return { tokens: await flashSongTokens(song, hear, say, signal), latent: null };
  const file = songSourcePath(song.id);
  const size = statSync(file).size;
  const model = flashTokenizerModel(deps);
  if (existsSync(heardPath(song.id)) && (encoder || existsSync(latentPath(song.id)))) {
    try {
      const saved = JSON.parse(await readFile(heardPath(song.id), "utf8")) as Heard;
      if (saved.size === size && saved.model === model && saved.tokens.length > 0) return { tokens: saved.tokens, latent: encoder ? null : await readFile(latentPath(song.id)) };
    } catch {
      await rm(heardPath(song.id), { force: true });
    }
  }
  let tokens = await ownCodes(song);
  if (tokens && encoder) {
    await mkdir(paths.abcCache, { recursive: true });
    await writeFile(heardPath(song.id), JSON.stringify({ size, model, tokens } satisfies Heard));
    return { tokens, latent: null };
  }
  say("Listening to the song");
  await claimYue2(deps);
  const client = deps.yue2.client;
  const flac = await toFlac48k(file);
  if (!tokens) {
    if (!model) throw new TranscribeError("The audio tokenizer is not installed, so Flash cannot continue from a song yet");
    const id = await client.submitTokenize(flac, model);
    const { status, error } = await client.wait(id, { signal });
    if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The song could not be tokenized, check the YuE2 log");
    tokens = (await client.resultJson<{ codes: number[] }>(id)).codes ?? [];
    if (!tokens.length) throw new TranscribeError("The song came back with no audio tokens");
  }
  if (encoder) {
    await mkdir(paths.abcCache, { recursive: true });
    await writeFile(heardPath(song.id), JSON.stringify({ size, model, tokens } satisfies Heard));
    return { tokens, latent: null };
  }
  say("Encoding the song");
  const id = await client.submitVaeEncode(flac);
  const { status, error } = await client.wait(id, { signal });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The song could not be encoded, check the YuE2 log");
  const latent = (await client.resultRaw(id)).body;
  if (latent.length < latentFrameBytes) throw new TranscribeError("The song came back with an empty latent");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(latentPath(song.id), latent);
  await writeFile(heardPath(song.id), JSON.stringify({ size, model, tokens } satisfies Heard));
  return { tokens, latent };
}

async function timedLines(deps: PipelineDeps, song: Song) {
  if (!hasSungLyrics(song)) return null;
  const saved = await readLyricSync(song.id);
  if (saved) return saved.lines;
  if (!lyricsAlignerPath() && (!latentReady(song) || !(deps.engine.status().state === "ready" || deps.engine.servers.usable("lyrics")))) return null;
  return syncSongLyrics(deps, song).then(
    (sync) => sync.lines,
    () => null,
  );
}

async function fadeStart(song: Song) {
  const { shortTerm } = await measureLoudness(songMp3Path(song.id));
  if (shortTerm.length < 8) return song.duration;
  const sorted = shortTerm.map((f) => f.s).sort((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)] as number;
  const loud = shortTerm.filter((f) => f.s >= usual - 3).at(-1);
  if (!loud || loud.t >= song.duration - 2.5) return song.duration;
  return Math.max(Math.min(song.duration, 10), loud.t - 1);
}

async function voiceClip(song: Song, lines: { text: string; start: number }[] | null) {
  const want = Math.min(flashKeepLimits.voice, song.duration);
  const from = loudestStart((await measureLoudness(songMp3Path(song.id))).shortTerm, want);
  const sung = (lines ?? []).filter((l) => !isTagLine(l.text));
  const near = (t: number) => sung.reduce((best, l) => (Math.abs(l.start - t) < Math.abs(best.start - t) ? l : best), sung[0] as { text: string; start: number });
  if (sung.length < 3) return { start: from, end: Math.min(song.duration, from + want) };
  const first = near(from);
  const last = near(first.start + want);
  if (last.start - first.start < want / 2) return { start: from, end: Math.min(song.duration, from + want) };
  return { start: Math.max(0, first.start - 0.2), end: Math.max(0, last.start - 0.2) };
}

async function soundClip(deps: PipelineDeps, song: Song, tokens: number[], a: number, b: number) {
  const want = Math.min(deps.settings.get().flash.referenceSeconds || 60, 60) * latentHz;
  if (b - a <= want) return tokens.slice(a, b);
  const { shortTerm } = await measureLoudness(songMp3Path(song.id));
  const inside = shortTerm.filter((f) => f.t >= a / latentHz && f.t <= b / latentHz).map((f) => ({ t: f.t - a / latentHz, s: f.s }));
  const from = Math.min(a + Math.round(loudestStart(inside, want / latentHz) * latentHz), b - want);
  return tokens.slice(from, from + want);
}

export async function keptAudio(deps: PipelineDeps, jobId: string, keep: FlashKeep, signal: AbortSignal, hear = false, encoder = false, flash?: FlashHear): Promise<Kept> {
  const song = deps.songs.get(keep.songId);
  if (!song || song.status !== "done") throw new Error("The song to continue from is gone, pick it again");
  const say = (detail: string) => deps.progress.stepTo(jobId, "analyze", detail, 0, 0, { activity: "Preparing" });
  if (keep.mode === "replace") {
    if (!encoder) throw new Error("Replacing a section on Flash needs its song encoder, put encoder-ms2.gguf or encoder.gguf in the models/flash folder");
    const heard = await listen(deps, song, say, signal, true, flash);
    const a = Math.round(keep.start * latentHz);
    const b = Math.round(keep.end * latentHz);
    if (b > heard.tokens.length - 1) throw new Error("The part to replace runs past the end of the song");
    return { mode: "replace", songId: song.id, start: a / latentHz, end: b / latentHz, from: a, tokens: heard.tokens, yue: [], lyrics: "", add: 0, reference: [] };
  }
  say("Finding the part to keep");
  const lines = keep.mode === "extend" ? null : await timedLines(deps, song);
  let { start, end } = keep;
  if (keep.mode === "extend" && keep.auto) end = await fadeStart(song);
  if (keep.mode === "voice" && keep.auto) ({ start, end } = await voiceClip(song, lines));
  const heard = await listen(deps, song, say, signal, encoder, flash);
  const frames = heard.latent ? Math.min(heard.tokens.length, Math.floor(heard.latent.length / latentFrameBytes)) : heard.tokens.length;
  const a = Math.max(0, Math.min(frames - 1, Math.round(start * latentHz)));
  const b = Math.max(a + 1, Math.min(frames, Math.round(end * latentHz)));
  if ((b - a) / latentHz < flashKeepLimits.min) throw new Error(`Keep at least ${flashKeepLimits.min} seconds of the song`);
  const yue = heard.latent ? rounded(heard.latent.subarray(a * latentFrameBytes, b * latentFrameBytes)) : [];
  const lyrics = keep.mode === "extend" ? "" : await keptWords(deps, song, lines, a / latentHz, b / latentHz, say, signal);
  const reference = hear ? await soundClip(deps, song, heard.tokens, a, b) : [];
  return { mode: keep.mode, songId: song.id, start: frame(a / latentHz), end: frame(b / latentHz), from: a, tokens: heard.tokens.slice(a, b), yue, lyrics, add: keep.add, reference };
}

export async function songLatent(songId: string, client: FlashClient, say: (detail: string) => void, signal: AbortSignal) {
  const file = songSourcePath(songId);
  const cache = flashLatentPath(songId, statSync(file).size);
  if (existsSync(cache)) return readFile(cache);
  say("Encoding the song");
  const latent = await client.encode(await toF32Pcm48k(file), signal);
  if (latent.length < flashFrameBytes) throw new Error("Flash's encoder returned an empty latent");
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(cache, latent);
  return latent;
}

export async function songTokens(deps: PipelineDeps, song: Song, say: (detail: string) => void, signal: AbortSignal, flash?: FlashHear) {
  const heard = await listen(deps, song, say, signal, true, flash);
  return heard.tokens;
}

export const latentRows =(latent: Buffer, from: number, to: number) => rounded(latent.subarray(from * flashFrameBytes, to * flashFrameBytes));

export async function keptPrefix(kept: Kept, client: FlashClient, say: (detail: string) => void, signal: AbortSignal) {
  if (kept.yue.length) return { prefix_tokens: kept.tokens, prefix_yue: kept.yue };
  const latent = await songLatent(kept.songId, client, say, signal);
  if (kept.mode === "replace") {
    const a = kept.from;
    const b = Math.round(kept.end * latentHz);
    const frames = Math.min(kept.tokens.length, Math.floor(latent.length / flashFrameBytes));
    if (b >= frames) throw new Error("The part to replace runs past the end of the encoded song");
    return { prefix_tokens: kept.tokens.slice(0, a), prefix_latent: latentRows(latent, 0, a), suffix_tokens: kept.tokens.slice(b, frames), suffix_latent: latentRows(latent, b, frames) };
  }
  const frames = Math.min(kept.tokens.length, Math.floor(latent.length / flashFrameBytes) - kept.from);
  if (frames <= 0) throw new Error("The part to keep is past the end of the encoded song");
  return { prefix_tokens: kept.tokens.slice(0, frames), prefix_latent: latentRows(latent, kept.from, kept.from + frames) };
}

export async function spliceReplaced(kept: Kept, wav: Buffer, offset: number, gainDb: number) {
  const song = new Float32Array(Uint8Array.from(await toF32Pcm48k(songSourcePath(kept.songId))).buffer);
  const win = new Float32Array(Uint8Array.from(await wavToF32(wav)).buffer);
  const undo = 10 ** (-gainDb / 20);
  const total = song.length / 2;
  const off = Math.round(offset * 48000);
  const winEnd = Math.min(total, off + win.length / 2);
  const fade = Math.round(1.5 * 48000);
  const x1 = Math.max(off, Math.round(kept.start * 48000) - fade);
  const x0 = Math.max(off, x1 - fade);
  const y0 = Math.min(winEnd, Math.round(kept.end * 48000) + fade);
  const y1 = Math.min(winEnd, y0 + fade);
  const out = new Float32Array(song);
  for (let i = x0; i < y1; i++) {
    const w = i < x1 ? (i - x0) / Math.max(1, x1 - x0) : i < y0 ? 1 : 1 - (i - y0) / Math.max(1, y1 - y0);
    for (let c = 0; c < 2; c++) out[i * 2 + c] = (1 - w) * (song[i * 2 + c] ?? 0) + w * (win[(i - off) * 2 + c] ?? 0) * undo;
  }
  return f32ToWav(Buffer.from(out.buffer));
}

async function keptWords(deps: PipelineDeps, song: Song, lines: { text: string; start: number }[] | null, start: number, end: number, say: (detail: string) => void, signal: AbortSignal) {
  if (song.instrumental) return "";
  if (lines?.length) {
    const sung = mashupLyrics([{ lyrics: song.lyrics, instrumental: false, duration: song.duration, start, end, timed: lines }]);
    return sung === "[Instrumental]" ? "" : sung;
  }
  say("Listening for the words in the part to keep");
  const heard = await deps.assist.sliceWords({ source: songSourcePath(song.id), start, end, title: song.title, caption: song.caption, signal }).catch(() => null);
  if (signal.aborted) throw new Error("Cancelled");
  return heard ?? "";
}

export function joinKept(kept: Kept, wav: Buffer, tailOnly = false) {
  if (kept.mode === "voice") return dropWavStart(wav, flashKeepLimits.join);
  return crossfadeOnto(songSourcePath(kept.songId), tailOnly ? kept.end - flashKeepLimits.join : kept.start, kept.end, wav, flashKeepLimits.join);
}

export function keptLead(kept: Kept | null) {
  if (!kept || kept.mode === "voice" || kept.end - kept.start <= flashKeepLimits.join) return null;
  return toWav48k(songSourcePath(kept.songId), `atrim=start=${kept.start.toFixed(3)}:end=${(kept.end - flashKeepLimits.join).toFixed(3)},asetpts=PTS-STARTPTS`);
}
