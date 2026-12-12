import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { EnhanceRequest, EnhanceResult, LyricsRequest, LyricsResult, Settings } from "@runo/shared";
import { AssistError, tidyCaption, weakLyrics } from "./common";
import { enhanceUser, lyricsUser } from "./prompts";
import { enhanceSpec, lyricsSpec, weakStyles } from "./target";

const EnhanceShape = z.object({ styles: z.string() });
const LyricsShape = z.object({ title: z.string(), lyrics: z.string(), styles: z.string() });

const fallbackModels = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);
const effortModels = /^claude-(fable|mythos|opus-5|sonnet-5|haiku-5|opus-4-[678]|sonnet-4-6)/;

type Effort = "low" | "medium" | "high";
export type Ask<T> = { system: string; user: string; shape: z.ZodType<T>; effort: Effort; maxTokens: number; onDelta?: (kind: "thinking" | "text", chars: number) => void };

export function anthropicClient(settings: Settings) {
  const apiKey = settings.anthropicApiKey.trim();
  if (!apiKey) throw new AssistError("Add a Claude API key first, under Settings, Connections");
  return new Anthropic({ apiKey, maxRetries: 2 });
}

export function modelOf(settings: Settings) {
  const model = settings.anthropicModel.trim();
  if (!model) throw new AssistError("Pick a Claude model first, under Settings, Connections");
  return model;
}

export async function ask<T>(settings: Settings, request: Ask<T>, signal?: AbortSignal): Promise<T> {
  const client = anthropicClient(settings);
  const model = modelOf(settings);
  const fallback = fallbackModels.has(model);
  try {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: request.maxTokens,
        system: request.system,
        messages: [{ role: "user", content: request.user }],
        output_config: { format: betaZodOutputFormat(request.shape), ...(effortModels.test(model) ? { effort: request.effort } : {}) },
        ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      },
      { signal },
    );
    const onDelta = request.onDelta;
    if (onDelta) {
      stream.on("text", (delta) => onDelta("text", delta.length)).on("thinking", (delta) => onDelta("thinking", delta.length));
      stream.on("streamEvent", (event) => {
        if (event.type === "content_block_start" && event.content_block.type !== "text") onDelta("thinking", 0);
      });
    }
    const response = await stream.finalMessage();
    if (response.stop_reason === "refusal") throw new AssistError("Claude declined to write that, try rewording the request");
    if (response.stop_reason === "max_tokens") throw new AssistError("Claude ran out of room before finishing, try again");
    if (!response.parsed_output) throw new AssistError("Claude answered in an unexpected shape, try again");
    return response.parsed_output;
  } catch (err) {
    throw describe(err, model);
  }
}

function describe(err: unknown, model: string) {
  if (err instanceof AssistError || err instanceof Anthropic.APIUserAbortError) return err;
  if (err instanceof Anthropic.AuthenticationError) return new AssistError("The Claude API key was rejected, check it under Settings, Connections");
  if (err instanceof Anthropic.PermissionDeniedError) return new AssistError("The Claude API key is not allowed to use this model");
  if (err instanceof Anthropic.NotFoundError) return new AssistError(`Claude has no model called ${model}, check the model under Settings, Connections`);
  if (err instanceof Anthropic.RateLimitError) return new AssistError("Claude rate limit reached, try again in a minute");
  if (err instanceof Anthropic.BadRequestError) return new AssistError(`Claude rejected the request: ${err.message}`);
  if (err instanceof Anthropic.APIConnectionError) return new AssistError("Could not reach the Claude API, check the internet connection");
  if (err instanceof Anthropic.APIError) {
    console.error(`claude ${model} ${err.status}: ${err.message}`);
    return new AssistError("Claude is having trouble right now, try again later");
  }
  return err;
}

async function askTwice<T>(settings: Settings, request: Ask<T>, weak: (answer: T) => boolean, signal?: AbortSignal) {
  const first = await ask(settings, request, signal);
  return weak(first) ? ask(settings, request, signal) : first;
}

export async function anthropicEnhance(input: EnhanceRequest, settings: Settings, signal?: AbortSignal): Promise<EnhanceResult> {
  const { system } = enhanceSpec(input.target);
  const user = enhanceUser(input.styles, input.lyrics, input.instrumental, input.source);
  const answer = await askTwice(settings, { system, user, shape: EnhanceShape, effort: "low", maxTokens: 8000 }, (a) => weakStyles(input.target, a.styles, input.styles), signal);
  const styles = tidyCaption(answer.styles);
  if (!styles || weakStyles(input.target, styles, input.styles)) throw new AssistError("Claude could not expand that style prompt, try again");
  return { styles, provider: "anthropic", model: modelOf(settings) };
}

export async function anthropicLyrics(input: LyricsRequest, settings: Settings, signal?: AbortSignal, language = settings.vocalLanguage): Promise<LyricsResult> {
  const { system } = lyricsSpec(input.target);
  const user = lyricsUser(input.prompt, input.styles, input.language || language, input.current, input.preset);
  const answer = await askTwice(settings, { system, user, shape: LyricsShape, effort: "medium", maxTokens: 16000 }, (a) => weakLyrics(a.lyrics), signal);
  const lyrics = answer.lyrics.trim();
  if (!lyrics || weakLyrics(lyrics)) throw new AssistError("Claude stopped early, try again");
  return { lyrics, title: answer.title.trim(), styles: tidyCaption(answer.styles), provider: "anthropic", model: modelOf(settings) };
}

export async function anthropicModelList(settings: Settings, signal?: AbortSignal) {
  const client = anthropicClient(settings);
  const ids: string[] = [];
  try {
    for await (const model of client.models.list({ limit: 100 }, { signal })) ids.push(model.id);
  } catch (err) {
    throw describe(err, "");
  }
  return ids;
}
