import { z } from "zod";
import { isSectionHeader } from "@runo/shared";
import { systemPrompt, transcriptSchema, userPrompt } from "./prompt";
import { GeminiError, generateJson } from "../gemini/client";

export const TranscriptSchema = z.object({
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
  sections: z
    .array(
      z.object({
        tag: z.string(),
        performer: z.string().default(""),
        description: z.string().default(""),
        lines: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  lookup: z.object({ wanted: z.boolean().default(false), query: z.string().default("") }).prefault({}),
});
export type Transcript = z.infer<typeof TranscriptSchema>;
export type TranscribeResult = Transcript & { model: string; source?: string };

export type TranscribeInput = {
  apiKey: string;
  audio: Buffer;
  mimeType?: string;
  hints?: { title?: string; duration?: number; caption?: string };
  signal?: AbortSignal;
  schema?: unknown;
  note?: string;
  models?: string[];
};

export async function transcribeLyrics({ apiKey, audio, mimeType = "audio/mp3", hints = {}, signal, schema, note, models }: TranscribeInput): Promise<TranscribeResult> {
  if (audio.length > 18 * 1024 * 1024) throw new GeminiError("The audio is too large to send inline");
  const ask = [userPrompt(hints), note?.trim()].filter(Boolean).join("\n");
  const parts = [{ inlineData: { mimeType, data: audio.toString("base64") } }, { text: ask }];
  const { data, model } = await generateJson({ apiKey, system: systemPrompt, parts, schema: schema ?? transcriptSchema, signal, models }, TranscriptSchema);
  return { ...data, model };
}

export function formatLyrics(t: Transcript) {
  if (t.instrumental) return "[Instrumental]";
  const blocks = t.sections
    .map((s) => {
      const tag = bare(s.tag).replace(/\s+-\s+.*$/, "");
      const who = bare(s.performer).toLowerCase();
      const about = bare(s.description).replace(/[.\s]+$/, "");
      const lines = s.lines.map(noteLine).filter(Boolean);
      if (!tag && lines.length === 0) return "";
      const sung = lines.some((l) => !onlyNote(l));
      const head = `[${tag || "Verse"}${who && sung ? `: ${who}` : ""}]`;
      return [head, ...(about ? [`[${about.charAt(0).toLowerCase()}${about.slice(1)}]`] : []), ...lines].join("\n");
    })
    .filter(Boolean);
  return blocks.join("\n").slice(0, 7500);
}

const bare = (text: string) => text.replace(/[[\]]/g, "").trim();

const onlyNote = (line: string) => /^\[[^\]\n]*\]$/.test(line.trim());

function noteLine(line: string) {
  const text = line.trim();
  if (!onlyNote(text) || isSectionHeader(text)) return text;
  return `[${text.charAt(1).toLowerCase()}${text.slice(2)}`;
}

export function hasWords(t: Transcript) {
  return !t.instrumental && t.sections.some((s) => s.lines.some((l) => l.trim() && !onlyNote(l)));
}

export function recognizedTitle(t: Transcript) {
  if (!t.song.recognized || t.confidence === "low") return "";
  const title = t.song.title.trim();
  if (!title) return "";
  const artist = t.song.artist.trim();
  return `${artist ? `${artist} - ` : ""}${title}`.slice(0, 120);
}
