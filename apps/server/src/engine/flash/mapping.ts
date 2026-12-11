import { maxClips, tierInfo, type CreateRequest, type FlashRequestInput, type ModelTier, type Settings, type Song } from "@runo/shared";
import { captionFor, lyricsFor, PlanError, round4, titleFrom, type Plan } from "../plan";

export function planFlash(req: CreateRequest, settings: Settings, source: Song | null, tier: ModelTier): Plan {
  const cover = !!req.audio && !!source;
  const mode = cover ? (req.audio?.mode ?? "cover") : null;
  if (mode && mode !== "cover") throw new PlanError(`${tierInfo[tier].label} only creates songs and covers right now, pick another model for that edit`);
  const caption = captionFor(req);
  let lyrics = lyricsFor(req);
  if (cover && !lyrics && source) lyrics = source.instrumental ? "[Instrumental]" : source.lyrics.trim();
  const needsLyrics = !lyrics && !req.instrumental;
  if (!caption && !needsLyrics) throw new PlanError("Describe the style first, Flash needs a caption");
  const clips = Math.min(maxClips, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const supplied = req.yue2.abc.trim();
  const flash: FlashRequestInput = { caption, lyrics, stream: req.yue2.stream };
  if (req.duration > 0) flash.duration = req.duration;
  else if (cover && source) flash.duration = Math.min(600, Math.round(source.duration));
  if (req.bpm > 0) flash.bpm = req.bpm;
  if (req.keyscale) flash.keyscale = req.keyscale;
  if (req.timesignature) flash.timesignature = req.timesignature;
  if (supplied && cover) flash.score = supplied;
  if (Math.abs(weird - 0.5) > 0.001) flash.sampling = { music: { temperature: round4(0.85 + 0.3 * weird) } };
  if (req.seed >= 0) flash.seed = req.seed;
  else if (settings.advanced.seed >= 0) flash.seed = settings.advanced.seed;
  const derived = cover && source ? `${source.title} (Cover)` : "";
  const title = req.title.trim() || derived || (lyrics && lyrics !== "[Instrumental]" ? titleFrom(lyrics, caption, "") : "");
  return {
    tier,
    engine: "flash",
    kind: cover ? "cover" : "song",
    taskType: cover ? "cover" : "text2music",
    needsLm: false,
    clips,
    base: {
      caption,
      lyrics,
      synth_model: "ace-music-v1-flash",
      task_type: cover ? "cover" : "text2music",
      duration: flash.duration ?? 0,
      vocal_language: settings.vocalLanguage,
      seed: flash.seed ?? -1,
    },
    yue2: null,
    flash,
    needsLyrics,
    title,
    caption,
    lyrics,
    instrumental: req.instrumental || lyrics === "[Instrumental]",
    extras: cover ? { score_origin: supplied ? "supplied" : "transcribed", ...(req.yue2.evenBars && !supplied ? { even_bars: true } : {}) } : {},
  };
}
