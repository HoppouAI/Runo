import type { EnhanceRequest, EnhanceResult, LyricsRequest, LyricsResult, Settings } from "@opensuno/shared";
import { AssistError, parseAnswer, tidyCaption, weakEnhance, weakLyrics } from "./common";
import { EnhanceAnswer, LyricsAnswer, enhanceSchema, enhanceSystem, enhanceUser, lyricsSchema, lyricsSystem, lyricsUser } from "./prompts";
import { remoteChatJson } from "./remote";

export type OpenAiTarget = { endpoint: string; apiKey: string };

export function openaiTarget(settings: Settings): OpenAiTarget {
  if (settings.openaiMode === "custom") {
    const endpoint = settings.openaiEndpoint.trim();
    if (!endpoint) throw new AssistError("Add the address of your OpenAI compatible server first, under Settings, Integrations");
    return { endpoint, apiKey: settings.openaiApiKey };
  }
  if (!settings.openaiApiKey.trim()) throw new AssistError("Add an OpenAI API key first, under Settings, Integrations");
  return { endpoint: "https://api.openai.com/v1", apiKey: settings.openaiApiKey };
}

function chatJson(settings: Settings, request: { system: string; user: string; schema: unknown; temperature: number; maxTokens: number }, signal?: AbortSignal) {
  const { endpoint, apiKey } = openaiTarget(settings);
  const model = settings.openaiModel.trim();
  if (!model) throw new AssistError("Pick an OpenAI model first, under Settings, Integrations");
  return remoteChatJson({
    endpoint,
    apiKey,
    model,
    system: request.system,
    user: request.user,
    schema: request.schema,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
    thinkingOff: settings.openaiMode !== "official",
    signal,
  });
}

export async function openaiEnhance(input: EnhanceRequest, settings: Settings, signal?: AbortSignal): Promise<EnhanceResult> {
  const text = await chatJson(
    settings,
    {
      system: enhanceSystem,
      user: enhanceUser(input.styles, input.lyrics, input.instrumental, input.source),
      schema: enhanceSchema,
      temperature: 0.8,
      maxTokens: 1500,
    },
    signal,
  );
  const answer = parseAnswer(text, EnhanceAnswer);
  const styles = tidyCaption(answer.styles);
  if (!styles || weakEnhance(styles, input.styles)) throw new AssistError("OpenAI could not expand that style prompt, try again");
  return { styles, provider: "openai", model: settings.openaiModel.trim() };
}

export async function openaiLyrics(input: LyricsRequest, settings: Settings, signal?: AbortSignal, language = settings.vocalLanguage): Promise<LyricsResult> {
  const text = await chatJson(
    settings,
    {
      system: lyricsSystem,
      user: lyricsUser(input.prompt, input.styles, input.language || language),
      schema: lyricsSchema,
      temperature: 1,
      maxTokens: 4000,
    },
    signal,
  );
  const answer = parseAnswer(text, LyricsAnswer);
  const lyrics = answer.lyrics.trim();
  if (!lyrics || weakLyrics(lyrics)) throw new AssistError("OpenAI stopped early, try again");
  return { lyrics, title: answer.title.trim(), styles: tidyCaption(answer.styles), provider: "openai", model: settings.openaiModel.trim() };
}