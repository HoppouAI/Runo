import type { EnhanceRequest, EnhanceResult, LyricsRequest, LyricsResult, Settings } from "@runo/shared";
import { generateJson } from "../gemini/client";
import { EnhanceAnswer, LyricsAnswer, enhanceUser, lyricsUser } from "./prompts";
import { AssistError, tidyCaption } from "./common";
import { enhanceSpec, lyricsSpec } from "./target";

export async function geminiEnhance(input: EnhanceRequest, settings: Settings, signal?: AbortSignal): Promise<EnhanceResult> {
  const parts = [{ text: enhanceUser(input.styles, input.lyrics, input.instrumental, input.source) }];
  const { system, schema } = enhanceSpec(input.target);
  const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system, parts, schema, signal, temperature: 0.8 }, EnhanceAnswer);
  const styles = tidyCaption(data.styles);
  if (!styles) throw new AssistError("Gemini did not return a style description");
  return { styles, provider: "gemini", model };
}

export async function geminiLyrics(
  input: LyricsRequest,
  settings: Settings,
  signal?: AbortSignal,
  language = settings.vocalLanguage,
): Promise<LyricsResult> {
  const parts = [{ text: lyricsUser(input.prompt, input.styles, input.language || language, input.current, input.preset) }];
  const { system, schema } = lyricsSpec(input.target);
  const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system, parts, schema, signal, temperature: 1 }, LyricsAnswer);
  const lyrics = data.lyrics.trim();
  if (!lyrics) throw new AssistError("Gemini did not return any lyrics");
  return { lyrics, title: data.title.trim(), styles: tidyCaption(data.styles), provider: "gemini", model };
}
