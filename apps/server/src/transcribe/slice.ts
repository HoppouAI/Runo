import { rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { geminiTranscribeModels, type Settings } from "@runo/shared";
import type { LocalLlama } from "../assist/local";
import { toF32Mono16k, toMp3, toWav16k } from "../audio/ffmpeg";
import { paths } from "../config";
import { formatLyrics, transcribeLyrics, type TranscribeResult } from "./gemini";
import { localTranscribe } from "./local";
import { lyricsListener, qwenTranscribe } from "./qwen";
import { openaiTranscribe, whisperServerTranscribe } from "./remote";

type SliceInput = { settings: Settings; local: LocalLlama; source: string; start: number; end: number; title: string; caption: string; signal?: AbortSignal };

export async function hearSlice({ settings, local, source, start, end, title, caption, signal }: SliceInput): Promise<TranscribeResult | null> {
  const cut = `atrim=start=${start.toFixed(2)}:end=${end.toFixed(2)},asetpts=PTS-STARTPTS`;
  const hints = { title, duration: end - start, caption };
  const provider = lyricsListener(settings);
  if (provider === "qwen") return qwenTranscribe({ settings, pcm: await toF32Mono16k(source, cut), title, signal });
  if (provider === "whisper") {
    const wav = await toWav16k(source, cut);
    if (settings.whisperMode === "server") return whisperServerTranscribe({ settings, local, audio: wav, hints, signal });
    const audioPath = resolve(paths.tmp, `slice-${Date.now()}-${Math.floor(Math.random() * 1e9)}.wav`);
    await writeFile(audioPath, wav);
    try {
      return await localTranscribe({ audioPath, hints, settings, local, signal });
    } finally {
      await rm(audioPath, { force: true });
    }
  }
  if (provider === "openai") return openaiTranscribe({ settings, local, audio: await toMp3(source, 96, cut), hints, signal });
  const apiKey = settings.geminiApiKey.trim();
  if (provider !== "gemini" || !apiKey) return null;
  return transcribeLyrics({ apiKey, audio: await toMp3(source, 96, cut), hints, signal, models: geminiTranscribeModels(settings) });
}

export async function sliceWords(input: SliceInput): Promise<string | null> {
  const heard = await hearSlice(input);
  if (!heard) return null;
  if (heard.instrumental) return "";
  return formatLyrics(heard)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("["))
    .join("\n");
}
