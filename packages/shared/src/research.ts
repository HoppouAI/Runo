import { z } from "zod";
import type { Settings } from "./settings";
import { geminiOnlyImports } from "./transcribe";

export const CaptionProvider = z.enum(["engine", "flash", "gemini"]);
export type CaptionProvider = z.infer<typeof CaptionProvider>;

export type LyricsSearchSettings = Pick<Settings, "lyricsSearch" | "searxngUrl" | "geminiApiKey">;

export function normalizeSearxngUrl(raw: string) {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

export function lyricsSearchReady(settings: LyricsSearchSettings) {
  return settings.lyricsSearch && normalizeSearxngUrl(settings.searxngUrl).length > 0 && settings.geminiApiKey.trim().length > 0;
}

export function captionWriter(settings: Pick<Settings, "captionProvider" | "geminiApiKey" | "geminiOnlyImports">): CaptionProvider {
  if (geminiOnlyImports(settings)) return "gemini";
  if (settings.captionProvider === "flash") return "flash";
  return settings.captionProvider === "gemini" && settings.geminiApiKey.trim().length > 0 ? "gemini" : "engine";
}

export const SearxngTestBody = z.object({ url: z.string().trim().max(300) });
export type SearxngTestBody = z.infer<typeof SearxngTestBody>;

export type SearxngTestResult = { results: number; engines: string[]; sample: string };

export type LyricsSource = { url: string; host: string; title: string };

export type DescribeResult = { caption: string; model: string; bpm?: number; keyscale?: string; timesignature?: string; language?: string };
