import {
  AceRequest,
  lmFileFor,
  type AceRequestInput,
  type EnhanceRequest,
  type EnhanceResult,
  type LyricsRequest,
  type LyricsResult,
  type Settings,
} from "@opensuno/shared";
import type { EngineSupervisor } from "../engine/supervisor";
import { resolveInstalledModel } from "../setup/manifest";
import { AssistError, styleHint, tidyCaption } from "./common";

export async function engineEnhance(input: EnhanceRequest, settings: Settings, engine: EngineSupervisor, signal?: AbortSignal): Promise<EnhanceResult> {
  const sourceLyrics = input.source && !input.source.instrumental ? input.source.lyrics.trim() : "";
  const lyrics = input.instrumental || (input.source?.instrumental && !input.lyrics.trim()) ? "[Instrumental]" : input.lyrics.trim() || sourceLyrics;
  const req: AceRequestInput = lyrics
    ? { lm_mode: "format", caption: input.styles, lyrics, use_cot_caption: true }
    : { lm_mode: "inspire", caption: input.styles, lyrics: "", vocal_language: settings.vocalLanguage };
  const filled = await runLm(req, settings, engine, signal);
  const styles = tidyCaption(filled.caption);
  if (!styles || styles === input.styles.trim()) throw new AssistError("The composer could not expand that style prompt, try adding a few more words");
  return { styles, provider: "engine", model: settings.lmSize };
}

export async function engineLyrics(
  input: LyricsRequest,
  settings: Settings,
  engine: EngineSupervisor,
  signal?: AbortSignal,
  language = settings.vocalLanguage,
): Promise<LyricsResult> {
  const hint = styleHint(input.styles);
  const query = hint ? `${input.prompt.trim()}. Style: ${hint}` : input.prompt.trim();
  const filled = await runLm({ lm_mode: "inspire", caption: query, lyrics: "", vocal_language: input.language || language }, settings, engine, signal);
  const lyrics = filled.lyrics.trim();
  if (!lyrics) throw new AssistError("The composer did not write any lyrics, try a different request");
  return { lyrics, title: "", styles: tidyCaption(filled.caption), provider: "engine", model: settings.lmSize };
}

async function runLm(req: AceRequestInput, settings: Settings, engine: EngineSupervisor, signal?: AbortSignal) {
  if (!engine.isReady()) {
    await engine.start();
    if (!engine.isReady()) throw new AssistError(engine.status().message || "The engine is not running");
  }
  engine.setBusy(true);
  try {
    const client = engine.client;
    const lmModel = resolveInstalledModel(`${lmFileFor(settings.lmSize, settings.lmQuality)}.gguf`);
    const id = await client.submitLm({ ...req, lm_model: lmModel });
    const status = await client.wait(id, { signal });
    if (status !== "done") throw new AssistError(status === "cancelled" ? "Cancelled" : "The composer failed, check the engine logs");
    const [filled] = await client.resultJson<unknown[]>(id);
    return AceRequest.parse(filled);
  } finally {
    engine.setBusy(false);
  }
}