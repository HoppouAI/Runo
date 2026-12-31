import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sepModels, type FlashReferencePart, type Song } from "@runo/shared";
import { paths } from "../../config";
import { songMp3Path } from "../../audio/files";
import { loudestStart, measureLoudness, toMp3, toWav48k, wavToF32 } from "../../audio/ffmpeg";
import type { AceClient } from "../client";
import type { PipelineDeps } from "../pipeline";
import { missingSepModels } from "../separate";
import { TranscribeError } from "../yue2/abc";
import { sectionStart, sectionTimes, type BarTime, type SectionTime } from "../yue2/reference";
import { claimYue2, flashTokenizerModel } from "../yue2/run";
import { songWords, type FlashHear } from "./keep";

export type SoundReference = { tokens: number[]; vocalFree: boolean; start: number };

const cachePath = (songId: string, model: string) => resolve(paths.abcCache, `${songId}.sound.${model}.json`);

async function claimAce(deps: PipelineDeps) {
  if (deps.engine.isReady()) return;
  await deps.engine.start();
  if (!deps.engine.isReady()) throw new Error(deps.engine.status().message || "The engine is not running");
}

async function withoutVocals(deps: PipelineDeps, wav: Buffer, signal: AbortSignal) {
  const split = async (client: AceClient) => {
    const id = await client.submitSeparate(wav, { steps: [{ model: sepModels.vocals, input: "mix", keep: { Vocals: "v", Instrumental: "inst" } }], outputs: [{ name: "instrumental", from: ["inst"] }], overlap: 2 });
    if ((await client.wait(id, { signal })) !== "done") throw new Error("The engine could not take the vocals out");
    const part = (await client.resultParts(id)).find((p) => p.name === "instrumental");
    if (!part) throw new Error("The engine did not return the instrumental");
    return Buffer.from(part.body);
  };
  return deps.engine.servers.use("stems", { sep: ["vocals"] }, split, async () => {
    if (missingSepModels(["vocals"]).length) throw new Error("The vocal separation model is not installed");
    await claimAce(deps);
    return split(deps.engine.client);
  });
}

type Clip = { start: number; seconds: number; label?: string; vocal?: boolean };

const referenceSpread = 50;

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

function lyricBlock(lyrics: string, label: string) {
  const blocks: { tag: string; lines: string[] }[] = [];
  for (const line of lyrics.split("\n")) {
    const tag = line.trim().match(/^\[([^\]]+)\]$/);
    if (tag) blocks.push({ tag: tag[1]!, lines: [] });
    else if (line.trim() && blocks.length) blocks[blocks.length - 1]!.lines.push(line.trim());
  }
  const hit = blocks.find((b) => plain(b.tag) === plain(label) && b.lines.length);
  return hit ? `[${hit.tag}]\n${hit.lines.join("\n")}` : null;
}

function clipWords(source: Song, clip: Clip, vocalFree: boolean) {
  if (vocalFree || source.instrumental || clip.vocal === false) return "[Instrumental]";
  return (clip.label && lyricBlock(source.lyrics, clip.label)) || songWords(source);
}

function phraseSeconds(section: SectionTime, measures: BarTime[], target: number) {
  const bars = measures.slice(section.bar, section.bar + section.bars);
  if (bars.length < 2) return Math.min(section.seconds, target * 1.5);
  const span = (n: number) => bars[n - 1]!.end - bars[0]!.start;
  const counts = [...Array.from({ length: Math.floor(bars.length / 4) }, (_, i) => (i + 1) * 4), bars.length];
  return span(counts.reduce((a, b) => (Math.abs(span(b) - target) < Math.abs(span(a) - target) ? b : a)));
}

function sectionClips(source: Song, total: number, abc: string, measures: BarTime[]): Clip[] | null {
  const list = sectionTimes(abc, measures);
  const inner = list.filter((s) => !/^(intro|outro)/i.test(s.label));
  const pool = inner.length ? inner : list;
  const count = total <= 20 ? 2 : total <= 60 ? 3 : 4;
  if (pool.length < count) return null;
  const picked: SectionTime[] = [];
  for (let k = 0; k < count; k++) {
    const from = (k * source.duration) / count;
    const to = ((k + 1) * source.duration) / count;
    const free = pool.filter((s) => !picked.includes(s));
    const inside = free.filter((s) => s.start >= from && s.start < to);
    const mid = (from + to) / 2;
    picked.push(inside.find((s) => s.vocal) ?? inside[0] ?? free.reduce((a, b) => (Math.abs(b.start - mid) < Math.abs(a.start - mid) ? b : a)));
  }
  return picked.sort((a, b) => a.start - b.start).map((s) => ({ start: s.start, seconds: phraseSeconds(s, measures, total / count), label: s.label, vocal: s.vocal }));
}

async function yue2Clip(deps: PipelineDeps, wav: Buffer, model: string, signal: AbortSignal) {
  await claimYue2(deps);
  const client = deps.yue2.client;
  const id = await client.submitTokenize(await toMp3(wav), model);
  const { status, error } = await client.wait(id, { signal });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The source could not be tokenized, check the YuE2 log");
  return (await client.resultJson<{ codes: number[] }>(id)).codes ?? [];
}

function spreadClips(source: Song, total: number, abc: string, measures: BarTime[]): Clip[] {
  const duration = source.duration;
  if (duration <= total + 5) return [{ start: 0, seconds: duration }];
  const fromSections = sectionClips(source, total, abc, measures);
  if (fromSections) return fromSections;
  const count = total <= 20 ? 2 : total <= 60 ? 3 : 4;
  const seconds = total / count;
  return Array.from({ length: count }, (_, i) => ({ start: Math.min(Math.max(0, ((i + 0.5) / count) * duration - seconds / 2), duration - seconds), seconds }));
}

async function clipStart(part: FlashReferencePart, source: Song, seconds: number, abc: string, measures: BarTime[]) {
  if (part === "start") return 0;
  if (part === "end") return source.duration - seconds;
  if (part === "middle") return (source.duration - seconds) / 2;
  if (part === "loudest") return loudestStart((await measureLoudness(songMp3Path(source.id))).shortTerm, seconds);
  return sectionStart(abc, measures, part === "verse" ? "verse" : "chorus") ?? source.duration * 0.25;
}

export type RenderReference = { tokens: number[]; latents: number[] };

export const renderReferenceSeconds = (influence: number) => (influence <= 33 ? 5 : influence <= 66 ? 10 : 20);

export async function renderReference(deps: PipelineDeps, jobId: string, source: Song, abc: string, measures: BarTime[], seconds: number, signal: AbortSignal): Promise<RenderReference> {
  const tokenizer = flashTokenizerModel(deps) ?? "";
  const file = resolve(paths.abcCache, `${source.id}.render.${seconds}s.${tokenizer || "default"}.json`);
  if (existsSync(file)) {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as RenderReference;
      if (saved.tokens?.length && saved.latents?.length === saved.tokens.length * 64) return saved;
    } catch {
      await rm(file, { force: true });
    }
  }
  deps.progress.stepTo(jobId, "analyze", "Preparing the cover, cutting a clip for the renderer", 0, 0, { activity: "Preparing cover" });
  const length = Math.min(seconds, source.duration);
  const start = Math.min(Math.max(0, sectionStart(abc, measures, "chorus") ?? source.duration * 0.25), Math.max(0, source.duration - length));
  const mix = await toWav48k(songMp3Path(source.id), `atrim=start=${start.toFixed(2)}:duration=${length.toFixed(2)},asetpts=PTS-STARTPTS`);
  const tokens = await yue2Clip(deps, mix, tokenizer, signal);
  const client = deps.yue2.client;
  const id = await client.submitVaeEncode(await toMp3(mix));
  const { status, error } = await client.wait(id, { signal });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : error || "The renderer clip could not be encoded");
  const raw = (await client.resultRaw(id)).body;
  const frames = Math.min(tokens.length, Math.floor(raw.length / 256));
  if (!frames) throw new Error("The renderer clip came back empty");
  const latents = Array.from(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + frames * 256)), (v) => Math.round(v * 1e4) / 1e4);
  const reference = { tokens: tokens.slice(0, frames), latents };
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(file, JSON.stringify(reference));
  return reference;
}

export async function flashRenderReference(deps: PipelineDeps, jobId: string, source: Song, seconds: number, hear: FlashHear, signal: AbortSignal): Promise<RenderReference> {
  const split = deps.settings.get().flash.referenceVocals === false;
  const file = resolve(paths.abcCache, `${source.id}.flashrender.${seconds}s.gap.${split ? "" : "mix."}${hear.version}.json`);
  if (existsSync(file)) {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as RenderReference;
      if (saved.tokens?.length && saved.latents?.length === saved.tokens.length * 128) return saved;
    } catch {
      await rm(file, { force: true });
    }
  }
  const preparing = (detail: string) => deps.progress.stepTo(jobId, "analyze", detail, 0, 0, { activity: "Preparing cover" });
  preparing("Preparing the cover, cutting a clip for the renderer");
  const gap = 0.5;
  const length = Math.min(seconds - gap, source.duration);
  const start = length < source.duration ? Math.min(loudestStart((await measureLoudness(songMp3Path(source.id))).shortTerm, length), source.duration - length) : 0;
  const mix = await toWav48k(songMp3Path(source.id), `atrim=start=${start.toFixed(2)}:duration=${length.toFixed(2)},asetpts=PTS-STARTPTS,apad=pad_dur=${gap}`);
  const clip = split ? await withoutVocals(deps, mix, signal) : mix;
  preparing("Preparing the cover, encoding a clip for the renderer");
  const latent = await hear.client.encode(await wavToF32(clip), signal);
  const heard = await hear.client.tokenize(latent, source.caption.trim(), split ? "[Instrumental]" : songWords(source), signal);
  const frames = Math.min(heard.length, Math.floor(latent.length / 512));
  if (!frames) throw new Error("The renderer clip came back empty");
  const latents = Array.from(new Float32Array(Uint8Array.from(latent.subarray(0, frames * 512)).buffer), (v) => Math.round(v * 1e4) / 1e4);
  const reference = { tokens: heard.slice(0, frames), latents };
  await mkdir(paths.abcCache, { recursive: true });
  await writeFile(file, JSON.stringify(reference));
  return reference;
}

export async function soundReference(deps: PipelineDeps, jobId: string, source: Song, abc: string, measures: BarTime[], tokenizer: string, signal: AbortSignal, hear?: FlashHear): Promise<SoundReference> {
  const model = hear ? `audiotok.spread${referenceSpread}.${hear.version}` : tokenizer;
  const flash = deps.settings.get().flash;
  const split = flash.referenceVocals === false;
  const clipSeconds = flash.referenceSeconds ?? 40;
  const part = flash.referencePart ?? "start";
  const length = clipSeconds === 40 ? "" : clipSeconds ? `${clipSeconds}s.` : "full.";
  const tag = !clipSeconds || part === "chorus" ? "" : part === "spread" ? "sections." : `${part}.`;
  const file = cachePath(source.id, `${length}${tag}${split ? "" : "mix."}${model}`);
  if (existsSync(file)) {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as SoundReference;
      if (Array.isArray(saved.tokens) && saved.tokens.length > 0) return saved;
    } catch {
      await rm(file, { force: true });
    }
  }
  const preparing = (detail: string) => deps.progress.stepTo(jobId, "analyze", detail, 0, 0, { activity: "Preparing cover" });
  preparing(split ? "Preparing the cover, taking the vocals out of the reference" : "Preparing the cover, cutting the reference");
  const latest = Math.max(0, source.duration - clipSeconds);
  const clips: Clip[] = !clipSeconds ? [{ start: 0, seconds: 0 }] : part === "spread" ? spreadClips(source, clipSeconds, abc, measures) : [{ start: Math.min(Math.max(0, await clipStart(part, source, clipSeconds, abc, measures)), latest), seconds: clipSeconds }];
  if (clips.length > 1) console.log(`flash reference for ${source.title}: ${clips.map((c) => `${c.label ?? "clip"} at ${c.start.toFixed(1)}s for ${c.seconds.toFixed(1)}s`).join(", ")}`);
  const tokens: number[] = [];
  const latents: Buffer[] = [];
  const words: string[] = [];
  let vocalFree = split;
  for (const clip of clips) {
    const mix = await toWav48k(songMp3Path(source.id), clip.seconds ? `atrim=start=${clip.start.toFixed(2)}:duration=${clip.seconds.toFixed(2)},asetpts=PTS-STARTPTS` : undefined);
    const band = !split
      ? null
      : await withoutVocals(deps, mix, signal).catch((err: unknown) => {
          if (signal.aborted) throw err;
          console.warn(`flash reference keeps its vocals: ${err instanceof Error ? err.message : String(err)}`);
          return null;
        });
    if (!band) vocalFree = false;
    preparing("Preparing the cover, listening to the reference");
    if (hear) {
      latents.push(await hear.client.encode(await wavToF32(band ?? mix), signal));
      words.push(clipWords(source, clip, !!band));
    } else tokens.push(...((await yue2Clip(deps, band ?? mix, tokenizer, signal)) ?? []));
  }
  if (hear) tokens.push(...(latents.length > 1 ? await hear.client.tokenizeClips(latents, source.caption.trim(), words, signal, referenceSpread) : await hear.client.tokenize(latents[0]!, source.caption.trim(), words[0]!, signal, referenceSpread)));
  if (!tokens.length) throw new TranscribeError("The source came back with no audio tokens");
  const reference = { tokens, vocalFree, start: clips[0]!.start };
  if (vocalFree || !split) {
    await mkdir(paths.abcCache, { recursive: true });
    await writeFile(file, JSON.stringify(reference));
  }
  return reference;
}
