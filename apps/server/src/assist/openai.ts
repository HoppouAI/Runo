import type { ZodType } from "zod";
import type { EnhanceRequest, EnhanceResult, LyricsRequest, LyricsResult, Settings } from "@runo/shared";
import { AssistError, parseAnswer, tidyCaption, weakLyrics } from "./common";
import { EnhanceAnswer, LyricsAnswer, enhanceUser, lyricsUser } from "./prompts";
import { enhanceSpec, lyricsSpec, weakStyles } from "./target";
import { remoteChatJson } from "./remote";

export type OpenAiTarget = { endpoint: string; apiKey: string };

export function openaiTarget(settings: Settings): OpenAiTarget {
  if (settings.openaiMode === "custom") {
    const endpoint = settings.openaiEndpoint.trim();
    if (!endpoint) throw new AssistError("Add the address of your OpenAI compatible server first, under Settings, Connections");
    return { endpoint, apiKey: settings.openaiApiKey };
  }
  if (!settings.openaiApiKey.trim()) throw new AssistError("Add an OpenAI API key first, under Settings, Connections");
  return { endpoint: "https://api.openai.com/v1", apiKey: settings.openaiApiKey };
}

type ChatRequest = { system: string; user: string; schema: unknown; temperature: number; maxTokens: number; effort?: "low" | "medium" | "high" };

export function chatJson(settings: Settings, request: ChatRequest, signal?: AbortSignal) {
  const { endpoint, apiKey } = openaiTarget(settings);
  const model = settings.openaiModel.trim();
  if (!model) throw new AssistError("Pick an OpenAI model first, under Settings, Connections");
  return remoteChatJson({
    endpoint,
    apiKey,
    model,
    system: request.system,
    user: request.user,
    schema: request.schema,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
    thinkingOff: request.effort ? false : settings.openaiMode !== "official",
    effort: request.effort,
    signal,
  });
}

async function chatAnswer<T>(settings: Settings, request: ChatRequest, shape: ZodType<T>, weak: (answer: T) => boolean, signal?: AbortSignal): Promise<T> {
  const first = await chatJson(settings, request, signal);
  const answer = parseAnswer(first, shape);
  if (!weak(answer)) return answer;
  return parseAnswer(await chatJson(settings, request, signal), shape);
}

export async function openaiEnhance(input: EnhanceRequest, settings: Settings, signal?: AbortSignal): Promise<EnhanceResult> {
  const answer = await chatAnswer(
    settings,
    {
      ...enhanceSpec(input.target),
      user: enhanceUser(input.styles, input.lyrics, input.instrumental, input.source),
      temperature: 0.8,
      maxTokens: 1500,
    },
    EnhanceAnswer,
    (result) => weakStyles(input.target, result.styles, input.styles),
    signal,
  );
  const styles = tidyCaption(answer.styles);
  if (!styles || weakStyles(input.target, styles, input.styles)) throw new AssistError("OpenAI could not expand that style prompt, try again or pick a different model");
  return { styles, provider: "openai", model: settings.openaiModel.trim() };
}

export async function openaiLyrics(input: LyricsRequest, settings: Settings, signal?: AbortSignal, language = settings.vocalLanguage): Promise<LyricsResult> {
  const answer = await chatAnswer(
    settings,
    {
      ...lyricsSpec(input.target),
      user: lyricsUser(input.prompt, input.styles, input.language || language, input.current, input.preset),
      temperature: 1,
      maxTokens: 4000,
    },
    LyricsAnswer,
    (result) => weakLyrics(result.lyrics),
    signal,
  );
  const lyrics = answer.lyrics.trim();
  if (!lyrics || weakLyrics(lyrics)) throw new AssistError("OpenAI stopped early, try again or pick a different model");
  return { lyrics, title: answer.title.trim(), styles: tidyCaption(answer.styles), provider: "openai", model: settings.openaiModel.trim() };
}