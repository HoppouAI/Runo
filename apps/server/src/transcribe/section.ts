import { z } from "zod";
import { localJson, type LocalJsonInput, type LocalLlama } from "../assist/local";
import { AssistError } from "../assist/common";
import { type Transcript, type TranscribeResult } from "./gemini";
import { sectionSchema, sectionSystem, sectionUser } from "./prompt";
import type { WhisperSegment } from "./whisper";
import type { Settings } from "@runo/shared";

export type SectionHints = { title?: string; duration?: number; caption?: string };

export type SectionInput = {
  segments: WhisperSegment[];
  hints: SectionHints;
  settings: Settings;
  local: LocalLlama;
  listened: string;
  signal?: AbortSignal;
};

const FlatTranscript = z.object({
  song: z
    .object({
      recognized: z.boolean().default(false),
      title: z.string().default(""),
      artist: z.string().default(""),
    })
    .prefault({}),
  instrumental: z.boolean(),
  language: z.string().default(""),
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
  lines: z
    .array(
      z.object({
        section: z.string(),
        line: z.string(),
      }),
    )
    .default([]),
});

type FlatTranscript = z.infer<typeof FlatTranscript>;

function regroup(flat: FlatTranscript): Transcript {
  const sections: Transcript["sections"] = [];
  for (const entry of flat.lines) {
    const current = sections[sections.length - 1];
    if (current && current.tag === entry.section) current.lines.push(entry.line);
    else sections.push({ tag: entry.section, performer: "", description: "", lines: [entry.line] });
  }
  return { song: flat.song, instrumental: flat.instrumental, language: flat.language, confidence: flat.confidence, sections, lookup: { wanted: false, query: "" } };
}

export async function sectionTranscript(input: SectionInput): Promise<TranscribeResult> {
  if (input.segments.length === 0) return instrumental(input.listened);
  const heard = speechSeconds(input.segments);
  if (heard > 0 && heard < 2000) return instrumental(input.listened);
  const request: LocalJsonInput<FlatTranscript> = {
    system: sectionSystem,
    user: sectionUser(mergeChunks(input.segments), input.hints),
    schema: sectionSchema,
    shape: FlatTranscript,
    temperature: 0.3,
    maxTokens: 3000,
    contextSize: 8192,
    signal: input.signal,
  };
  const result = (await sectionOnce(input, request)) ?? (await sectionOnce(input, request));
  if (!result) throw new AssistError("The writing helper model could not organize the sections, try again or pick a different model");
  const transcript = regroup(result.data);
  return {
    ...transcript,
    language: transcript.language.slice(0, 8).toLowerCase(),
    model: `${input.listened} + ${result.model}`,
  };
}

function instrumental(listened: string): TranscribeResult {
  return { song: { recognized: false, title: "", artist: "" }, instrumental: true, language: "", confidence: "medium", sections: [], lookup: { wanted: false, query: "" }, model: listened };
}

async function sectionOnce(input: SectionInput, request: LocalJsonInput<FlatTranscript>): Promise<{ data: FlatTranscript; model: string } | null> {
  try {
    const answer = await localJson(input.settings, input.local, request);
    return weakSections(regroup(answer.data)) ? null : answer;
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

function speechSeconds(segments: WhisperSegment[]) {
  let total = 0;
  for (const segment of segments) {
    const start = parseStamp(segment.start);
    const end = parseStamp(segment.end);
    if (start !== null && end !== null) total += Math.max(0, end - start);
  }
  return total;
}

export function mergeChunks(segments: WhisperSegment[]): WhisperSegment[] {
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

export function parseStamp(stamp: string) {
  const match = stamp.match(/^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/);
  if (!match) return null;
  return Number(match[1]) * 3600000 + Number(match[2]) * 60000 + Number(match[3]) * 1000 + Number(match[4]);
}