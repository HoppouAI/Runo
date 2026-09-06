import { z } from "zod";
import { CoverGoal } from "./create";

export const AssistProvider = z.enum(["engine", "gemini"]);
export type AssistProvider = z.infer<typeof AssistProvider>;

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
});
export type EnhanceRequest = z.infer<typeof EnhanceRequest>;
export type EnhanceRequestInput = z.input<typeof EnhanceRequest>;

export type EnhanceResult = { styles: string; provider: AssistProvider; model: string };

export const LyricsRequest = z.object({
  prompt: z.string().trim().min(1).max(1000),
  styles: z.string().max(1000).default(""),
  language: z.string().max(8).default(""),
});
export type LyricsRequest = z.infer<typeof LyricsRequest>;
export type LyricsRequestInput = z.input<typeof LyricsRequest>;

export type LyricsResult = { lyrics: string; title: string; styles: string; provider: AssistProvider; model: string };
