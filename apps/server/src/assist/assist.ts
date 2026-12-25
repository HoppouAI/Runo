import { keepsLyricWords, restoreLyricLines, type EnhanceRequest, type EnhanceResult, type LyricsRequest, type LyricsResult } from "@runo/shared";
import type { EngineSupervisor } from "../engine/supervisor";
import type { FlashSupervisor } from "../engine/flash/supervisor";
import { flashEnhance } from "./flash";
import type { SettingsRepo } from "../db/repos/settings";
import { engineEnhance, engineLyrics } from "./engine";
import { geminiEnhance, geminiLyrics } from "./gemini";
import { LocalLlama, localEnhance, localLyrics } from "./local";
import { openaiEnhance, openaiLyrics } from "./openai";
import { anthropicEnhance, anthropicLyrics } from "./anthropic";
import { sliceWords } from "../transcribe/slice";

import { AssistError } from "./common";
import { coverNote, withCoverNote, withoutCoverNote } from "./cover-note";

export { AssistError };

export class Assist {
  constructor(
    private engine: EngineSupervisor,
    private settings: SettingsRepo,
    private local: LocalLlama,
    private flash: FlashSupervisor,
  ) {}

  sliceWords(input: { source: string; start: number; end: number; title: string; caption: string; signal?: AbortSignal }) {
    return sliceWords({ ...input, settings: this.settings.get(), local: this.local });
  }

  async enhance(input: EnhanceRequest, signal?: AbortSignal): Promise<EnhanceResult> {
    const result = await this.expand({ ...input, styles: withoutCoverNote(input.styles) }, signal);
    return { ...result, styles: withCoverNote(result.styles, coverNote(input)) };
  }

  private async expand(input: EnhanceRequest, signal?: AbortSignal): Promise<EnhanceResult> {
    const settings = this.settings.get();
    if (settings.enhanceProvider === "gemini") return geminiEnhance(input, settings, signal);
    if (settings.enhanceProvider === "local") return localEnhance(input, settings, this.local, signal);
    if (settings.enhanceProvider === "openai") return openaiEnhance(input, settings, signal);
    if (settings.enhanceProvider === "anthropic") return anthropicEnhance(input, settings, signal);
    const flash = await flashEnhance(input, this.flash, signal).catch(() => null);
    return flash ?? engineEnhance(input, settings, this.engine, signal);
  }

  async lyrics(input: LyricsRequest, signal?: AbortSignal): Promise<LyricsResult> {
    if (!input.preset) return this.write(input, signal);
    if (this.settings.get().lyricsProvider === "engine") throw new AssistError("The built in composer only writes new lyrics. Pick another writer under Settings, AI helpers to change these");
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await this.write(input, signal);
      if (!keepsLyricWords(input.current, result.lyrics)) continue;
      const lyrics = input.preset === "adlibs" ? result.lyrics : restoreLyricLines(input.current, result.lyrics);
      return { ...result, lyrics, title: "", styles: "" };
    }
    throw new AssistError("The writer changed some of the words, so nothing was applied. Try again");
  }

  private async write(input: LyricsRequest, signal?: AbortSignal): Promise<LyricsResult> {
    const settings = this.settings.get();
    const language = input.language || settings.vocalLanguage;
    if (settings.lyricsProvider === "gemini") return geminiLyrics(input, settings, signal, language);
    if (settings.lyricsProvider === "local") return localLyrics(input, settings, this.local, signal, language);
    if (settings.lyricsProvider === "openai") return openaiLyrics(input, settings, signal, language);
    if (settings.lyricsProvider === "anthropic") return anthropicLyrics(input, settings, signal, language);
    return engineLyrics(input, settings, this.engine, signal, language);
  }
}