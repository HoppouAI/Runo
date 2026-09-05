import { AceRequest, lmFileFor, type AceRequestInput, type EnhanceRequest, type EnhanceResult, type LyricsRequest, type LyricsResult, type Settings } from "@opensuno/shared";
import type { EngineSupervisor } from "../engine/supervisor";
import type { SettingsRepo } from "../db/repos/settings";
import { generateJson } from "../gemini/client";
import { resolveInstalledModel } from "../setup/manifest";
import { EnhanceAnswer, LyricsAnswer, enhanceSchema, enhanceSystem, enhanceUser, lyricsSchema, lyricsSystem, lyricsUser } from "./prompts";

export class AssistError extends Error {}

export class Assist {
  constructor(
    private engine: EngineSupervisor,
    private settings: SettingsRepo,
  ) {}

  async enhance(input: EnhanceRequest, signal?: AbortSignal): Promise<EnhanceResult> {
    const settings = this.settings.get();
    if (settings.enhanceProvider === "gemini") {
      const parts = [{ text: enhanceUser(input.styles, input.lyrics, input.instrumental, input.source) }];
      const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system: enhanceSystem, parts, schema: enhanceSchema, signal, temperature: 0.8 }, EnhanceAnswer);
      const styles = tidyCaption(data.styles);
      if (!styles) throw new AssistError("Gemini did not return a style description");
      return { styles, provider: "gemini", model };
    }
    const sourceLyrics = input.source && !input.source.instrumental ? input.source.lyrics.trim() : "";
    const lyrics = input.instrumental || (input.source?.instrumental && !input.lyrics.trim()) ? "[Instrumental]" : input.lyrics.trim() || sourceLyrics;
    const req: AceRequestInput = lyrics
      ? { lm_mode: "format", caption: input.styles, lyrics, use_cot_caption: true }
      : { lm_mode: "inspire", caption: input.styles, lyrics: "", vocal_language: settings.vocalLanguage };
    const filled = await this.runLm(req, settings, signal);
    const styles = tidyCaption(filled.caption);
    if (!styles || styles === input.styles.trim()) throw new AssistError("The composer could not expand that style prompt, try adding a few more words");
    return { styles, provider: "engine", model: settings.lmSize };
  }

  async lyrics(input: LyricsRequest, signal?: AbortSignal): Promise<LyricsResult> {
    const settings = this.settings.get();
    const language = input.language || settings.vocalLanguage;
    if (settings.lyricsProvider === "gemini") {
      const parts = [{ text: lyricsUser(input.prompt, input.styles, language) }];
      const { data, model } = await generateJson({ apiKey: settings.geminiApiKey, system: lyricsSystem, parts, schema: lyricsSchema, signal, temperature: 1 }, LyricsAnswer);
      const lyrics = data.lyrics.trim();
      if (!lyrics) throw new AssistError("Gemini did not return any lyrics");
      return { lyrics, title: data.title.trim(), styles: tidyCaption(data.styles), provider: "gemini", model };
    }
    const hint = styleHint(input.styles);
    const query = hint ? `${input.prompt.trim()}. Style: ${hint}` : input.prompt.trim();
    const filled = await this.runLm({ lm_mode: "inspire", caption: query, lyrics: "", vocal_language: language }, settings, signal);
    const lyrics = filled.lyrics.trim();
    if (!lyrics) throw new AssistError("The composer did not write any lyrics, try a different request");
    return { lyrics, title: "", styles: tidyCaption(filled.caption), provider: "engine", model: settings.lmSize };
  }

  private async runLm(req: AceRequestInput, settings: Settings, signal?: AbortSignal) {
    if (!this.engine.isReady()) {
      await this.engine.start();
      if (!this.engine.isReady()) throw new AssistError(this.engine.status().message || "The engine is not running");
    }
    this.engine.setBusy(true);
    try {
      const client = this.engine.client;
      const lmModel = resolveInstalledModel(`${lmFileFor(settings.lmSize, settings.lmQuality)}.gguf`);
      const id = await client.submitLm({ ...req, lm_model: lmModel });
      const status = await client.wait(id, { signal });
      if (status !== "done") throw new AssistError(status === "cancelled" ? "Cancelled" : "The composer failed, check the engine logs");
      const [filled] = await client.resultJson<unknown[]>(id);
      return AceRequest.parse(filled);
    } finally {
      this.engine.setBusy(false);
    }
  }
}

function tidyCaption(text: string) {
  return text.replace(/\s+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").trim();
}

function styleHint(styles: string) {
  const first = tidyCaption(styles).split(/(?<=\.)\s/)[0] ?? "";
  return first.length > 160 ? `${first.slice(0, 157).trimEnd()}...` : first;
}
