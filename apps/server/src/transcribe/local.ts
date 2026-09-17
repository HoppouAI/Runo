import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { LocalLlama } from "../assist/local";
import { AssistError } from "../assist/common";
import { config } from "../config";
import { sectionTranscript, type SectionHints } from "./section";
import { runWhisper } from "./whisper";
import { whisperModelInfo, whisperVad, type Settings } from "@opensuno/shared";
import type { TranscribeResult } from "./gemini";

export type WhisperTranscribeInput = {
  audioPath: string;
  hints: SectionHints;
  settings: Settings;
  local: LocalLlama;
  signal?: AbortSignal;
};

export async function localTranscribe(input: WhisperTranscribeInput): Promise<TranscribeResult> {
  const info = whisperModelInfo(input.settings.whisperModel);
  if (!info) throw new AssistError("Pick a Whisper model first, under Settings, Integrations");
  const modelPath = resolve(config.whisperModelsDir, info.file);
  if (!existsSync(modelPath)) throw new AssistError("The Whisper model is not downloaded yet, press Download next to it under Settings, Integrations");
  const vadPath = resolve(config.whisperModelsDir, whisperVad.file);
  const segments = await runWhisper({
    audioPath: input.audioPath,
    modelPath,
    vadModelPath: existsSync(vadPath) ? vadPath : undefined,
    signal: input.signal,
  });
  return sectionTranscript({
    segments,
    hints: input.hints,
    settings: input.settings,
    local: input.local,
    listened: `whisper ${info.id}`,
    signal: input.signal,
  });
}