import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { localJson, type LocalJsonInput, type LocalLlama } from "../assist/local";
import { AssistError } from "../assist/common";
import { config } from "../config";
import { TranscriptSchema, type Transcript, type TranscribeResult } from "./gemini";
import { sectionSchema, sectionSystem, sectionUser } from "./prompt";
import { runWhisper, type WhisperSegment } from "./whisper";
import { whisperModelInfo, whisperVad, type Settings } from "@opensuno/shared";

export type LocalTranscribeInput = {
  audioPath: string;
  hints: { title?: string; duration?: number; caption?: string };
  settings: Settings;
  local: LocalLlama;
  signal?: AbortSignal;
};

export async function localTranscribe(input: LocalTranscribeInput): Promise<TranscribeResult> {
  const info = whisperModelInfo(input.settings.whisperModel);
  if (!info) throw new AssistError("Pick a transcription model under Settings, Integrations first");
  const modelPath = resolve(config.modelsDir, info.file);
  if (!existsSync(modelPath)) throw new AssistError("The transcription model is not downloaded yet, press Download next to it here in Settings");
  const vadPath = resolve(config.modelsDir, whisperVad.file);
  const segments = await runWhisper({
    audioPath: input.audioPath,
    modelPath,
    vadModelPath: existsSync(vadPath) ? vadPath : undefined,
    signal: input.signal,
  });
  if (segments.length === 0) {
    return { song: { recognized: false, title: "", artist: "" }, instrumental: true, language: "", confidence: "medium", sections: [], model: `whisper ${info.id}` };
  }
  const heard = speechSeconds(segments);
  if (heard > 0 && heard < 2000) {
    return { song: { recognized: false, title: "", artist: "" }, instrumental: true, language: "", confidence: "medium", sections: [], model: `whisper ${info.id}` };
  }
  const request: LocalJsonInput<Transcript> = {
    system: sectionSystem,
    user: sectionUser(mergeChunks(segments), input.hints),
    schema: sectionSchema,
    shape: TranscriptSchema,
    temperature: 0.3,
    maxTokens: 2000,
    contextSize: 8192,
    signal: input.signal,
  };
  const result = (await sectionOnce(input, request)) ?? (await sectionOnce(input, request));
  if (!result) throw new AssistError("The local model could not organize the sections, try again or pick a different model");
  const transcript = result.data;
  return {
    ...transcript,
    language: transcript.language.slice(0, 8).toLowerCase(),
    model: `whisper ${info.id} + ${result.model}`,
  };
}

async function sectionOnce(input: LocalTranscribeInput, request: LocalJsonInput<Transcript>): Promise<{ data: Transcript; model: string } | null> {
  try {
    const answer = await localJson(input.settings, input.local, request);
    return weakSections(answer.data) ? null : answer;
  } catch (err) {
    if (err instanceof AssistError && /not JSON|unexpected shape/.test(err.message)) return null;
    throw err;
  }
}

function weakSections(transcript: Transcript) {
  if (transcript.instrumental) return false;
  const lines = transcript.sections.flatMap((section) => section.lines).filter((line) => line.trim());
  return lines.length < 3;
}

function speechSeconds(segments: { start: string; end: string; text: string }[]) {
  let total = 0;
  for (const segment of segments) {
    const start = parseStamp(segment.start);
    const end = parseStamp(segment.end);
    if (start !== null && end !== null) total += Math.max(0, end - start);
  }
  return total;
}

function mergeChunks(segments: WhisperSegment[]): WhisperSegment[] {
  const merged: WhisperSegment[] = [];
  for (const segment of segments) {
    const previous = merged[merged.length - 1];
    const previousEnd = previous ? parseStamp(previous.end) : null;
    const start = parseStamp(segment.start);
    const continues =
      previous &&
      previousEnd !== null &&
      start !== null &&
      start - previousEnd < 1500 &&
      !/[.!?"']$/.test(previous.text) &&
      previous.text.length < 60;
    if (continues && previous) {
      previous.text = `${previous.text} ${segment.text}`.slice(0, 400);
      previous.end = segment.end;
    } else {
      merged.push({ ...segment });
    }
  }
  return merged;
}

function parseStamp(stamp: string) {
  const match = stamp.match(/^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/);
  if (!match) return null;
  return Number(match[1]) * 3600000 + Number(match[2]) * 60000 + Number(match[3]) * 1000 + Number(match[4]);
}