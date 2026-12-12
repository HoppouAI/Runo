import type { AssistTarget } from "@runo/shared";
import { weakEnhance } from "./common";
import { enhanceSchema, enhanceSystem, lyricsSchema, lyricsSystem } from "./prompts";
import { flashLyricsSystem } from "./prompts-flash";
import { yue2EnhanceSchema, yue2EnhanceSystem, yue2LyricsSchema, yue2LyricsSystem } from "./prompts-yue2";

export type PromptSpec = { system: string; schema: unknown };

export function enhanceSpec(target: AssistTarget): PromptSpec {
  return target === "yue2" ? { system: yue2EnhanceSystem, schema: yue2EnhanceSchema } : { system: enhanceSystem, schema: enhanceSchema };
}

export function lyricsSpec(target: AssistTarget): PromptSpec {
  if (target === "flash") return { system: flashLyricsSystem, schema: lyricsSchema };
  return target === "yue2" ? { system: yue2LyricsSystem, schema: yue2LyricsSchema } : { system: lyricsSystem, schema: lyricsSchema };
}

export function weakStyles(target: AssistTarget, styles: string, input: string) {
  if (target !== "yue2") return weakEnhance(styles, input);
  const text = styles.trim();
  return text.split(",").filter((part) => part.trim()).length < 6 || text === input.trim();
}
