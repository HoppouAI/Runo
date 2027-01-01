import { z } from "zod";
import { DownloadItem } from "./engine";
import { CoverGoal } from "./create";
import { inlineCues, withoutInlineCues } from "./lyric-cues";

export const AssistProvider = z.enum(["engine", "gemini", "local", "openai", "anthropic"]);
export type AssistProvider = z.infer<typeof AssistProvider>;

export const AssistTarget = z.enum(["ace", "yue2", "flash"]);
export type AssistTarget = z.infer<typeof AssistTarget>;

export const LyricsPreset = z.enum(["flash", "sections", "adlibs"]);
export type LyricsPreset = z.infer<typeof LyricsPreset>;

export const lyricsPresets: { id: LyricsPreset; label: string; body: string; target?: AssistTarget; needsStyles?: boolean }[] = [
  { id: "flash", label: "Enhance for v1 Flash", body: "Adds the instruments and vocal notes Flash likes to every section, taken from your styles", target: "flash", needsStyles: true },
  { id: "sections", label: "Add section tags", body: "Sorts plain lyrics into verses, a chorus and a bridge" },
  { id: "adlibs", label: "Add ad-libs", body: "A few backing vocals in (parentheses) where they fit" },
];

export const lyricsEditIdeas = ["Add a chorus", "Write a hook", "Make the verse build toward something", "Add a bridge", "Tighten up the rhymes", "Make it more emotional", "Add an outro"];

const lyricWords = (line: string) => line.replace(/\([^()]*\)|\[[^\]\n]*\]/g, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export const isSectionTag = (line: string) => /^\s*\[[^\]\n]*\]\s*$/.test(line);

export function sungLines(lyrics: string) {
  return lyrics.split("\n").filter((line) => !isSectionTag(line) && lyricWords(line));
}

export function keepsLyricWords(before: string, after: string) {
  const a = sungLines(before).map(lyricWords);
  const b = sungLines(after).map(lyricWords);
  return a.length === b.length && a.every((line, i) => line === b[i]);
}

export function restoreLyricLines(before: string, after: string) {
  const original = sungLines(before);
  let next = 0;
  return after
    .split("\n")
    .map((line) => {
      if (isSectionTag(line) || !lyricWords(line)) return line;
      const kept = original[next++];
      if (kept === undefined) return line;
      const cue = inlineCues(line);
      return cue ? `${withoutInlineCues(kept)} ${cue}` : kept;
    })
    .join("\n");
}

export const EnhanceSource = z.object({
  mode: z.string().max(32).default("cover"),
  goal: CoverGoal.nullable().default(null),
  caption: z.string().max(2000).default(""),
  lyrics: z.string().max(8000).default(""),
  instrumental: z.boolean().default(false),
});
export type EnhanceSource = z.infer<typeof EnhanceSource>;

export const EnhanceRequest = z.object({
  styles: z.string().trim().min(1).max(1000),
  lyrics: z.string().max(8000).default(""),
  instrumental: z.boolean().default(false),
  source: EnhanceSource.nullable().default(null),
  target: AssistTarget.default("ace"),
});
export type EnhanceRequest = z.infer<typeof EnhanceRequest>;
export type EnhanceRequestInput = z.input<typeof EnhanceRequest>;

export type EnhanceResult = { styles: string; provider: AssistProvider; model: string };

export const LyricsRequest = z
  .object({
    prompt: z.string().trim().max(1000).default(""),
    preset: LyricsPreset.nullable().default(null),
    styles: z.string().max(1000).default(""),
    language: z.string().max(8).default(""),
    current: z.string().max(5000).default(""),
    target: AssistTarget.default("ace"),
  })
  .refine((r) => r.prompt || r.preset, { message: "Type a request first" })
  .refine((r) => !r.preset || r.current.trim(), { message: "There are no lyrics to change yet" });
export type LyricsRequest = z.infer<typeof LyricsRequest>;
export type LyricsRequestInput = z.input<typeof LyricsRequest>;

export type LyricsResult = { lyrics: string; title: string; styles: string; provider: AssistProvider; model: string };

export type AssistModelInfo = {
  id: string;
  label: string;
  repo: string;
  blurb: string;
  qualities: string[];
  defaultQuality: string;
  sizeBytes: Record<string, number>;
};

export const assistModels: AssistModelInfo[] = [
  {
    id: "gemma-4-E4B-it",
    label: "Gemma 4 E4B",
    repo: "ggml-org/gemma-4-E4B-it-GGUF",
    blurb: "The default pick. Small, quick and a good writer, leaves the most video memory free.",
    qualities: ["Q4_0", "Q8_0"],
    defaultQuality: "Q4_0",
    sizeBytes: { Q4_0: 4590807392, Q8_0: 8031242688 },
  },
  {
    id: "Qwen3-14B",
    label: "Qwen3 14B",
    repo: "Qwen/Qwen3-14B-GGUF",
    blurb: "The best writer of the set, needs a bigger slice of video memory.",
    qualities: ["Q4_K_M", "Q8_0"],
    defaultQuality: "Q4_K_M",
    sizeBytes: { Q4_K_M: 9001752960, Q8_0: 15698533728 },
  },
];

export function assistModelInfo(id: string) {
  return assistModels.find((model) => model.id === id);
}

export function assistFileName(id: string, quality: string) {
  return `${id}-${quality}.gguf`;
}

export function assistQuality(info: AssistModelInfo, quality: string) {
  return info.qualities.includes(quality) ? quality : info.defaultQuality;
}

export function assistSizeGb(info: AssistModelInfo, quality: string) {
  return Math.round(((info.sizeBytes[quality] ?? 0) / 1e9) * 10) / 10;
}

export const AssistModelsBody = z.object({
  model: z.string().trim().min(1).max(64),
  quality: z.string().trim().min(1).max(16),
});
export type AssistModelsBody = z.infer<typeof AssistModelsBody>;

export const AssistState = z.object({
  installed: z.record(z.string(), z.array(z.string())),
  downloads: z.array(DownloadItem),
  downloading: z.boolean(),
  loaded: z.boolean(),
  whisperInstalled: z.array(z.string()),
  vadInstalled: z.boolean(),
  qwenAsrInstalled: z.array(z.string()).default([]),
});
export type AssistState = z.infer<typeof AssistState>;

export const RemoteModels = z.object({ models: z.array(z.string().max(200)) });
export type RemoteModels = z.infer<typeof RemoteModels>;

export const RemoteModelsQuery = z.object({ target: z.enum(["openai", "whisper", "agent", "anthropic"]).default("openai") });
export type RemoteModelsQuery = z.infer<typeof RemoteModelsQuery>;
