import type { EnhanceRequest, EnhanceResult, LyricsRequest, LyricsResult, Settings } from "@opensuno/shared";
import { generateJson } from "../gemini/client";
import { EnhanceAnswer, LyricsAnswer, enhanceSchema, enhanceSystem, enhanceUser, lyricsSchema, lyricsSystem, lyricsUser } from "./prompts";
import { AssistError, tidyCaption } from "./common";

export async function geminiEnhance(input: EnhanceRequest, settings: Settings, signal?: AbortSignal): Promise<EnhanceResult> {
  const parts = [{ text: enhanceUser(input.styles, input.lyrics, input.instrumental, input.source) }];
  const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system: enhanceSystem, parts, schema: enhanceSchema, signal, temperature: 0.8 }, EnhanceAnswer);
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
  const parts = [{ text: lyricsUser(input.prompt, input.styles, input.language || language, input.current) }];
  const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system: lyricsSystem, parts, schema: lyricsSchema, signal, temperature: 1 }, LyricsAnswer);
  const lyrics = data.lyrics.trim();
  if (!lyrics) throw new AssistError("Gemini did not return any lyrics");
  return { lyrics, title: data.title.trim(), styles: tidyCaption(data.styles), provider: "gemini", model };
}