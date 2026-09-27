import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  getLlama,
  InsufficientMemoryError,
  JinjaTemplateChatWrapper,
  LlamaChatSession,
  LlamaJsonSchemaGrammar,
  LlamaLogLevel,
  readGgufFileInfo,
  type ChatWrapper,
  type Llama,
  type LlamaModel,
} from "node-llama-cpp";
import type { ZodType } from "zod";
import {
  assistFileName,
  assistModelInfo,
  assistQuality,
  type EnhanceRequest,
  type EnhanceResult,
  type LyricsRequest,
  type LyricsResult,
  type Settings,
} from "@opensuno/shared";
import { config } from "../config";
import { AssistError, parseAnswer, tidyCaption, weakEnhance, weakLyrics } from "./common";
import { EnhanceAnswer, LyricsAnswer, enhanceSchema, enhanceSystem, enhanceUser, lyricsSchema, lyricsSystem, lyricsUser } from "./prompts";

const idleMs = 5 * 60 * 1000;

type GenerateInput = {
  modelPath: string;
  system: string;
  user: string;
  schema: unknown;
  temperature: number;
  maxTokens: number;
  contextSize?: number;
  signal?: AbortSignal;
};

export class LocalLlama {
  constructor(private busy: () => boolean = () => false) {}

  private llama: Llama | null = null;
  private model: LlamaModel | null = null;
  private modelPath = "";
  private chatWrapper: ChatWrapper | null = null;
  private loading: Promise<void> | null = null;
  private idle: ReturnType<typeof setTimeout> | null = null;
  private active = new Set<Promise<unknown>>();

  loaded() {
    return this.model !== null;
  }

  async generate(input: GenerateInput): Promise<string> {
    if (this.busy()) throw new AssistError("The engine is busy with a song, try this helper again once it finishes");
    const task = this.prompt(input);
    this.active.add(task);
    try {
      return await task;
    } finally {
      this.active.delete(task);
    }
  }

  private async prompt(input: GenerateInput): Promise<string> {
    await this.ensure(input.modelPath);
    const model = this.model;
    const llama = this.llama;
    const wrapper = this.chatWrapper;
    if (!model || !llama) throw new AssistError("The local model is not loaded");
    const grammar = new LlamaJsonSchemaGrammar(llama, input.schema as unknown as ConstructorParameters<typeof LlamaJsonSchemaGrammar>[1]);
    const context = await model.createContext({ contextSize: input.contextSize ?? 4096 });
    try {
      const session = new LlamaChatSession({ contextSequence: context.getSequence(), systemPrompt: input.system, ...(wrapper ? { chatWrapper: wrapper } : {}) });
      return await session.prompt(input.user, { grammar, temperature: input.temperature, maxTokens: input.maxTokens, signal: input.signal });
    } finally {
      context.dispose();
      this.touch();
    }
  }

  private async ensure(modelPath: string) {
    if (this.model && this.modelPath === modelPath) return;
    if (this.loading) await this.loading.catch(() => undefined);
    if (this.model && this.modelPath === modelPath) return;
    await this.disposeNow();
    if (!existsSync(modelPath)) throw new AssistError("The assist model is not downloaded yet, press Download next to it here in Settings");
    this.loading = this.load(modelPath);
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  private async load(modelPath: string) {
    this.llama ??= await getLlama({ logLevel: LlamaLogLevel.warn });
    try {
      this.model = await this.llama.loadModel({ modelPath });
      this.modelPath = modelPath;
      this.chatWrapper = await this.resolveChatWrapper(modelPath);
      this.touch();
    } catch (err) {
      this.model = null;
      this.modelPath = "";
      this.chatWrapper = null;
      if (err instanceof InsufficientMemoryError) throw new AssistError("Not enough video memory for the assist model, try a smaller quality, a smaller model, or stop the engine first");
      if (err instanceof Error && /failed to load model/i.test(err.message)) throw new AssistError("The assist model file could not be loaded, download it again under Settings, Integrations");
      throw err;
    }
  }

  private async resolveChatWrapper(modelPath: string) {
    try {
      const info = await readGgufFileInfo(modelPath, { readTensorInfo: false });
      const template = (info.metadata.tokenizer as unknown as Record<string, unknown> | undefined)?.chat_template;
      if (typeof template === "string" && template.includes("enable_thinking")) return new JinjaTemplateChatWrapper({ template, reasoning: false });
    } catch {}
    return null;
  }

  private touch() {
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.unload(), idleMs);
  }

  async unload() {
    while (this.active.size > 0) await Promise.allSettled([...this.active]);
    await this.disposeNow();
  }

  private async disposeNow() {
    if (this.idle) {
      clearTimeout(this.idle);
      this.idle = null;
    }
    const model = this.model;
    this.model = null;
    this.modelPath = "";
    model?.dispose();
  }
}

export async function localEnhance(input: EnhanceRequest, settings: Settings, local: LocalLlama, signal?: AbortSignal): Promise<EnhanceResult> {
  const request = {
    system: enhanceSystem,
    user: enhanceUser(input.styles, input.lyrics, input.instrumental, input.source),
    schema: enhanceSchema,
    shape: EnhanceAnswer,
    temperature: 0.8,
    maxTokens: 300,
    signal,
  };
  const first = await localJson(settings, local, request);
  const answer = weakEnhance(first.data.styles, input.styles) ? await localJson(settings, local, request) : first;
  const styles = tidyCaption(answer.data.styles);
  if (!styles || weakEnhance(styles, input.styles)) throw new AssistError("The local model could not expand that style prompt, try again or pick a different model");
  return { styles, provider: "local", model: answer.model };
}

export async function localLyrics(
  input: LyricsRequest,
  settings: Settings,
  local: LocalLlama,
  signal?: AbortSignal,
  language = settings.vocalLanguage,
): Promise<LyricsResult> {
  const request = {
    system: lyricsSystem,
    user: lyricsUser(input.prompt, input.styles, input.language || language, input.current),
    schema: lyricsSchema,
    shape: LyricsAnswer,
    temperature: 1,
    maxTokens: 1200,
    signal,
  };
  const first = await localJson(settings, local, request);
  const answer = weakLyrics(first.data.lyrics) ? await localJson(settings, local, request) : first;
  const lyrics = answer.data.lyrics.trim();
  if (!lyrics || weakLyrics(lyrics)) throw new AssistError("The local model stopped early, try again or pick a different model");
  return { lyrics, title: answer.data.title.trim(), styles: tidyCaption(answer.data.styles), provider: "local", model: answer.model };
}

export type LocalJsonInput<T> = {
  system: string;
  user: string;
  schema: unknown;
  shape: ZodType<T>;
  temperature: number;
  maxTokens: number;
  contextSize?: number;
  signal?: AbortSignal;
};

export async function localJson<T>(settings: Settings, local: LocalLlama, input: LocalJsonInput<T>): Promise<{ data: T; model: string }> {
  const info = assistModelInfo(settings.assistModel);
  if (!info) throw new AssistError("Pick a writing helper model first, under Settings, Integrations");
  const quality = assistQuality(info, settings.assistQuality);
  const modelPath = resolve(config.assistModelsDir, assistFileName(info.id, quality));
  const text = await local.generate({
    modelPath,
    system: input.system,
    user: input.user,
    schema: input.schema,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
    contextSize: input.contextSize,
    signal: input.signal,
  });
  return { data: parseAnswer(text, input.shape), model: `${info.label} ${quality}` };
}