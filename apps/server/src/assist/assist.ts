import type { EnhanceRequest, EnhanceResult, LyricsRequest, LyricsResult } from "@runo/shared";
import type { EngineSupervisor } from "../engine/supervisor";
import type { SettingsRepo } from "../db/repos/settings";
import { engineEnhance, engineLyrics } from "./engine";
import { geminiEnhance, geminiLyrics } from "./gemini";
import { LocalLlama, localEnhance, localLyrics } from "./local";
import { openaiEnhance, openaiLyrics } from "./openai";
import { anthropicEnhance, anthropicLyrics } from "./anthropic";

export { AssistError } from "./common";

export class Assist {
  constructor(
    private engine: EngineSupervisor,
    private settings: SettingsRepo,
    private local: LocalLlama,
  ) {}

  async enhance(input: EnhanceRequest, signal?: AbortSignal): Promise<EnhanceResult> {
    const settings = this.settings.get();
    if (settings.enhanceProvider === "gemini") return geminiEnhance(input, settings, signal);
    if (settings.enhanceProvider === "local") return localEnhance(input, settings, this.local, signal);
    if (settings.enhanceProvider === "openai") return openaiEnhance(input, settings, signal);
    if (settings.enhanceProvider === "anthropic") return anthropicEnhance(input, settings, signal);
    return engineEnhance(input, settings, this.engine, signal);
  }

  async lyrics(input: LyricsRequest, signal?: AbortSignal): Promise<LyricsResult> {
    const settings = this.settings.get();
    const language = input.language || settings.vocalLanguage;
    if (settings.lyricsProvider === "gemini") return geminiLyrics(input, settings, signal, language);
    if (settings.lyricsProvider === "local") return localLyrics(input, settings, this.local, signal, language);
    if (settings.lyricsProvider === "openai") return openaiLyrics(input, settings, signal, language);
    if (settings.lyricsProvider === "anthropic") return anthropicLyrics(input, settings, signal, language);
    return engineLyrics(input, settings, this.engine, signal, language);
  }
}