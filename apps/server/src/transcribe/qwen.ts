import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { qwenAsrModels, transcriptionProvider, type DownloadItem, type QwenAsrModel, type Settings } from "@runo/shared";
import { AssistError } from "../assist/common";
import { alignTexts, readyAligner } from "../audio/lyric-ctc";
import { config, paths } from "../config";
import { missingFiles, runoModelItem } from "../setup/runo-manifest";
import type { TranscribeResult } from "./gemini";
import { lyricLines, lyricSections, type SungLine, type SungWord } from "./song-lines";

type Piece = { start: number; end: number; language: string; text: string };

const languages: Record<string, string> = {
  Arabic: "ar",
  Cantonese: "yue",
  Chinese: "zh",
  Czech: "cs",
  Danish: "da",
  Dutch: "nl",
  English: "en",
  Filipino: "fil",
  Finnish: "fi",
  French: "fr",
  German: "de",
  Greek: "el",
  Hindi: "hi",
  Hungarian: "hu",
  Indonesian: "id",
  Italian: "it",
  Japanese: "ja",
  Korean: "ko",
  Macedonian: "mk",
  Malay: "ms",
  Persian: "fa",
  Polish: "pl",
  Portuguese: "pt",
  Romanian: "ro",
  Russian: "ru",
  Spanish: "es",
  Swedish: "sv",
  Thai: "th",
  Turkish: "tr",
  Vietnamese: "vi",
};

const spaceless = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu;
const surest = 0.15;

const filesOf = (id: QwenAsrModel) => {
  const info = qwenAsrModels.find((m) => m.id === id);
  return info ? [info.words, info.audio] : [];
};

const ready = (id: QwenAsrModel) => missingFiles(filesOf(id)).length === 0;

export const installedQwenAsr = () => qwenAsrModels.filter((m) => ready(m.id)).map((m) => m.id);

export const lyricsListener = (settings: Settings) => transcriptionProvider(settings, ready(settings.qwenAsrModel));

export function canWriteLyrics(settings: Settings) {
  const provider = lyricsListener(settings);
  return provider === "qwen" ? ready(settings.qwenAsrModel) : provider !== "engine";
}

export function qwenAsrItems(id: QwenAsrModel): DownloadItem[] {
  const info = qwenAsrModels.find((m) => m.id === id);
  return info ? missingFiles(filesOf(id)).map((path) => runoModelItem(path, path === info.audio ? `Lyrics listener ${info.label}, hearing part` : `Lyrics listener ${info.label}`, paths.commonModels)) : [];
}

async function hear(pcm: Buffer, model: QwenAsrModel, title: string, signal?: AbortSignal) {
  const [words, audio] = filesOf(model).map((path) => resolve(paths.commonModels, path.split("/")[1] as string));
  if (!words || !audio || !existsSync(words) || !existsSync(audio)) throw new AssistError("The Qwen3-ASR model is not downloaded yet, press Download next to it in Settings, under AI");
  const form = new FormData();
  form.append("request", JSON.stringify({ file: words, audio_file: audio, hint: title }));
  form.append("audio", new Blob([new Uint8Array(pcm)]), "audio.f32");
  const limit = AbortSignal.timeout(10 * 60 * 1000);
  const res = await fetch(`http://127.0.0.1:${config.runoPort}/words/transcribe`, { method: "POST", body: form, signal: signal ? AbortSignal.any([limit, signal]) : limit }).catch(() => {
    signal?.throwIfAborted();
    throw new AssistError("The engine did not answer, check that it is running on the Engine page");
  });
  const body = (await res.json().catch(() => null)) as { pieces?: Piece[]; language?: string; error?: string } | null;
  if (body?.pieces) return { pieces: body.pieces, language: body.language ?? "" };
  throw new AssistError(body?.error ? `The transcription failed: ${body.error}` : "The engine is too old to transcribe lyrics on its own, update it in Settings");
}

function spread(piece: Piece, parts: string[]): SungWord[] {
  const letters = Math.max(1, parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  return parts.map((text) => {
    const start = piece.start + ((piece.end - piece.start) * at) / letters;
    at += text.length;
    return { text, start, end: piece.start + ((piece.end - piece.start) * at) / letters };
  });
}

async function timed(pcm: Buffer, guess: SungWord[], signal?: AbortSignal): Promise<SungWord[]> {
  if (!(await readyAligner())) return guess;
  const found = await alignTexts(pcm, guess.map((w) => w.text), signal);
  signal?.throwIfAborted();
  const hits = found?.lines.filter((h) => h !== null) ?? [];
  if (!found || hits.length < guess.length / 2 || hits.reduce((n, h) => n + Math.exp(h.score), 0) / hits.length < surest) return guess;
  let last = 0;
  return guess.map(({ text }, i) => {
    const hit = found.lines[i];
    const start = hit?.start ?? last;
    last = Math.max(last, hit?.end ?? start);
    return { text, start, end: last };
  });
}

export async function qwenTranscribe({ settings, pcm, title, signal }: { settings: Settings; pcm: Buffer; title: string; signal?: AbortSignal }): Promise<TranscribeResult> {
  const { pieces, language } = await hear(pcm, settings.qwenAsrModel, title, signal);
  const all = pieces.map((p) => p.text).join(" ");
  const unspaced = (all.match(spaceless)?.length ?? 0) > all.length * 0.3;
  const split = (text: string) => (unspaced ? text.split(/(?<=[，。！？、,.!?])|\n/) : text.split(/\s+/)).map((t) => t.trim()).filter(Boolean);
  const guess = pieces.flatMap((piece) => spread(piece, split(piece.text)));
  const words = guess.length ? await timed(pcm, guess, signal) : [];
  const lines: SungLine[] = unspaced ? words.map((w) => ({ ...w, text: w.text.replace(/[，。、,.]+$/, "") })) : lyricLines(words);
  return {
    song: { recognized: false, title: "", artist: "" },
    instrumental: lines.length === 0,
    language: languages[language] ?? "",
    confidence: "medium",
    sections: lyricSections(lines),
    lookup: { wanted: false, query: "" },
    model: `Qwen3-ASR ${settings.qwenAsrModel === "large" ? "1.7B" : "0.6B"}`,
  };
}
