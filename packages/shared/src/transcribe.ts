import { z } from "zod";
import type { Settings } from "./settings";

export type LyricsTranscript = {
  lyrics: string;
  instrumental: boolean;
  language: string;
  title: string;
  confidence: "high" | "medium" | "low";
  model: string;
  source: string;
};

export const TranscribeProvider = z.enum(["auto", "engine", "qwen", "gemini", "whisper", "openai"]);
export type TranscribeProvider = z.infer<typeof TranscribeProvider>;
export type ResolvedTranscribeProvider = Exclude<TranscribeProvider, "auto">;

export const geminiTranscribeDefaults = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];
export const geminiTranscribeMax = 6;
export const GeminiModelId = z.string().trim().regex(/^[\w.-]{1,80}$/, "Model names are letters, numbers, dots and dashes");

export function geminiTranscribeModels(settings: Pick<Settings, "geminiTranscribeModels">) {
  const list = settings.geminiTranscribeModels.map((m) => m.trim()).filter(Boolean);
  return list.length ? list : geminiTranscribeDefaults;
}

export function geminiOnlyImports(settings: Pick<Settings, "geminiOnlyImports" | "geminiApiKey">) {
  return settings.geminiOnlyImports && settings.geminiApiKey.trim().length > 0;
}

export function transcriptionProvider(settings: Pick<Settings, "transcribeProvider" | "geminiApiKey" | "geminiOnlyImports">, qwenReady = false): ResolvedTranscribeProvider {
  if (geminiOnlyImports(settings)) return "gemini";
  if (settings.transcribeProvider === "auto") return settings.geminiApiKey.trim() ? "gemini" : qwenReady ? "qwen" : "engine";
  return settings.transcribeProvider;
}

export const QwenAsrModel = z.enum(["large", "small"]);
export type QwenAsrModel = z.infer<typeof QwenAsrModel>;

export type QwenAsrInfo = { id: QwenAsrModel; label: string; blurb: string; words: string; audio: string };

export const qwenAsrModels: QwenAsrInfo[] = [
  {
    id: "large",
    label: "Large",
    blurb: "The default, 1.7B. Gets a few more words right and is almost as fast. Uses about 5 GB of video memory while it listens.",
    words: "common/qwen3-asr-1.7b-q8_0.gguf",
    audio: "common/qwen3-asr-1.7b-audio-q8_0.gguf",
  },
  {
    id: "small",
    label: "Small",
    blurb: "0.6B, a smaller download that is a little faster. Gets a few more words wrong. Uses about 4 GB of video memory while it listens.",
    words: "common/qwen3-asr-0.6b-q8_0.gguf",
    audio: "common/qwen3-asr-0.6b-audio-q8_0.gguf",
  },
];

export const QwenAsrBody = z.object({ model: QwenAsrModel });
export type QwenAsrBody = z.infer<typeof QwenAsrBody>;

export type WhisperModelInfo = {
  id: string;
  label: string;
  blurb: string;
  file: string;
  sizeBytes: number;
};

export const whisperModels: WhisperModelInfo[] = [
  {
    id: "large-v3-turbo",
    label: "Turbo",
    blurb: "The default. Fast, multilingual and the best at hearing singing.",
    file: "ggml-large-v3-turbo.bin",
    sizeBytes: 1624555275,
  },
  {
    id: "small",
    label: "Small",
    blurb: "A third of the size, fine for clean recordings and quick tests.",
    file: "ggml-small.bin",
    sizeBytes: 487601967,
  },
];

export const whisperVad = { file: "ggml-silero-v6.2.0.bin", sizeBytes: 885098 };

export function whisperModelInfo(id: string) {
  return whisperModels.find((model) => model.id === id);
}

export const WhisperBody = z.object({ model: z.string().trim().min(1).max(64) });
export type WhisperBody = z.infer<typeof WhisperBody>;