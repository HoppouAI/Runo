import { generateJson } from "../gemini/client";
import { buildQuery, gatherSheets } from "../research/lyrics";
import { formatLyrics, hasWords, type TranscribeResult } from "./gemini";
import { ReconcileAnswer, reconcileSchema, reconcileSystem, reconcileUser } from "./research-prompt";

const maxRounds = 2;

export type ResearchInput = {
  apiKey: string;
  baseUrl: string;
  sources: number;
  audio: Buffer;
  mimeType?: string;
  first: TranscribeResult;
  fileName: string;
  hints: { title?: string; duration?: number };
  signal?: AbortSignal;
  onStage?: (detail: string) => void;
  models?: string[];
};

export type ResearchOutcome = { transcript: TranscribeResult; note: string };

export async function researchLyrics(input: ResearchInput): Promise<ResearchOutcome> {
  const { first } = input;
  if (first.instrumental || !hasWords(first)) return { transcript: first, note: "" };
  let query = first.lookup.query.trim() || buildQuery(first.song.title, first.song.artist, input.fileName);
  if (!query) return { transcript: first, note: "" };

  let best = first;
  let note = "";
  const audioPart = { inlineData: { mimeType: input.mimeType ?? "audio/mp3", data: input.audio.toString("base64") } };
  const song = { title: first.song.title.trim() || input.fileName.trim(), artist: first.song.artist.trim() };
  const recognized = [song.artist, first.song.title.trim()].filter(Boolean).join(" - ");

  for (let round = 0; round < maxRounds && query; round += 1) {
    input.onStage?.(round === 0 ? `Searching the web for "${query}"` : `Trying another search for "${query}"`);
    let sheets;
    try {
      sheets = (await gatherSheets({ baseUrl: input.baseUrl, query, limit: input.sources, signal: input.signal, song })).sheets;
    } catch (err) {
      return { transcript: best, note: err instanceof Error ? err.message : String(err) };
    }
    if (sheets.length === 0) {
      note = round === 0 ? "no lyric sheets came back from the search" : note;
      break;
    }
    input.onStage?.(`Checking ${sheets.length === 1 ? "the sheet" : `${sheets.length} sheets`} against the recording`);
    const parts = [audioPart, { text: reconcileUser(formatLyrics(best), sheets, { ...input.hints, recognized }) }];
    const { data, model } = await generateJson(
      { apiKey: input.apiKey, system: reconcileSystem, parts, schema: reconcileSchema, signal: input.signal, models: input.models },
      ReconcileAnswer,
    );
    const merged: TranscribeResult = { ...data, model, source: data.used.trim() };
    if (merged.instrumental || !hasWords(merged)) return { transcript: best, note: "the web check came back empty, kept the lyrics heard in the audio" };
    best = merged;
    const follow = data.followUpQuery.trim();
    if (data.used.trim()) return { transcript: best, note: "" };
    note = "none of the sheets matched the recording, kept the lyrics heard in the audio";
    if (!follow || follow.toLowerCase() === query.toLowerCase()) break;
    query = follow;
  }

  return { transcript: best, note };
}
