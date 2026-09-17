import { openaiTarget } from "../assist/openai";
import { AssistError } from "../assist/common";
import type { LocalLlama } from "../assist/local";
import { sectionTranscript, type SectionHints } from "./section";
import type { Settings } from "@opensuno/shared";
import type { TranscribeResult } from "./gemini";

type ApiSegment = { start?: number; end?: number; text?: string };
type TranscriptionResponse = { text?: string; segments?: ApiSegment[]; error?: { message?: string } };

export type RemoteTranscribeInput = {
  settings: Settings;
  local: LocalLlama;
  audio: Buffer;
  mimeType: string;
  fileName: string;
  endpoint: string;
  apiKey: string;
  model: string;
  listened: string;
  verbose: boolean;
  hints: SectionHints;
  signal?: AbortSignal;
};

export async function whisperServerTranscribe(input: Omit<RemoteTranscribeInput, "mimeType" | "fileName" | "endpoint" | "apiKey" | "model" | "listened" | "verbose">): Promise<TranscribeResult> {
  const settings = input.settings;
  const endpoint = settings.whisperEndpoint.trim();
  if (!endpoint) throw new AssistError("Add the address of your Whisper server first, under Settings, Integrations");
  const model = settings.whisperServerModel.trim();
  if (!model) throw new AssistError("Pick a model for your Whisper server first, under Settings, Integrations");
  return serverTranscribe({ ...input, mimeType: "audio/wav", fileName: "audio.wav", endpoint, apiKey: settings.whisperApiKey, model, listened: "whisper server", verbose: true });
}

export async function openaiTranscribe(input: Omit<RemoteTranscribeInput, "mimeType" | "fileName" | "endpoint" | "apiKey" | "model" | "listened" | "verbose">): Promise<TranscribeResult> {
  const { endpoint, apiKey } = openaiTarget(input.settings);
  const model = input.settings.openaiTranscribeModel.trim();
  if (!model) throw new AssistError("Pick an OpenAI transcription model first, under Settings, Integrations");
  const verbose = input.settings.openaiMode !== "official" || model === "whisper-1";
  return serverTranscribe({ ...input, mimeType: "audio/mp3", fileName: "audio.mp3", endpoint, apiKey, model, listened: "openai", verbose });
}

async function serverTranscribe(input: RemoteTranscribeInput): Promise<TranscribeResult> {
  const segments = await requestTranscription(input);
  return sectionTranscript({
    segments,
    hints: input.hints,
    settings: input.settings,
    local: input.local,
    listened: `${input.listened} ${input.model}`,
    signal: input.signal,
  });
}

async function requestTranscription(input: RemoteTranscribeInput) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(input.audio)], { type: input.mimeType }), input.fileName);
  form.append("model", input.model);
  form.append("response_format", input.verbose ? "verbose_json" : "json");
  let res: Response;
  try {
    res = await fetch(`${base(input.endpoint)}/audio/transcriptions`, {
      method: "POST",
      headers: input.apiKey.trim() ? { authorization: `Bearer ${input.apiKey.trim()}` } : {},
      body: form,
      signal: input.signal,
    });
  } catch (err) {
    if (input.signal?.aborted) throw err;
    throw new AssistError(`Could not reach the transcription server at ${base(input.endpoint)}`);
  }
  const data = (await res.json().catch(() => ({}))) as TranscriptionResponse;
  if (!res.ok) throw new AssistError(describe(res.status, data.error?.message));
  const segments = (data.segments ?? [])
    .map((segment) => ({ start: stamp(segment.start ?? 0), end: stamp(segment.end ?? segment.start ?? 0), text: (segment.text ?? "").trim() }))
    .filter((segment) => segment.text);
  if (segments.length > 0) return segments;
  const text = (data.text ?? "").trim();
  return text ? [{ start: stamp(0), end: stamp(input.hints.duration ?? 0), text }] : [];
}

function stamp(seconds: number) {
  const total = Math.max(0, Math.round(seconds * 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(Math.floor(total / 3600000))}:${two(Math.floor((total % 3600000) / 60000))}:${two(Math.floor((total % 60000) / 1000))}.${String(total % 1000).padStart(3, "0")}`;
}

function base(endpoint: string) {
  return endpoint.trim().replace(/\/+$/, "");
}

function describe(status: number, detail?: string) {
  const first = detail?.split("\n")[0] ?? "";
  if (status === 401 || status === 403) return "The transcription server rejected the API key";
  if (status === 404) return "The transcription server did not find the endpoint or the model, check the address and the model name";
  return first ? `The transcription server answered with ${status}: ${first}` : `The transcription server answered with ${status}`;
}