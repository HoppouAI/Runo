import { flashReferenceWeight, flashSamplerInfo, maxClips, stripLyricCues, tierInfo, type CreateRequest, type FlashRequestInput, type ModelTier, type Settings, type Song } from "@runo/shared";
import { captionFor, lyricsFor, PlanError, round4, titleFrom, type Plan } from "../plan";

export function planFlash(req: CreateRequest, settings: Settings, source: Song | null, tier: ModelTier, mashup: Song[] = []): Plan {
  const cover = !!req.audio && !!source;
  const mode = cover ? (req.audio?.mode ?? "cover") : null;
  if (mode && mode !== "cover" && mode !== "mashup") throw new PlanError(`${tierInfo[tier].label} only creates songs, covers and mashups right now, pick another model for that edit`);
  if (mode === "mashup" && mashup.length !== 2) throw new PlanError("A Flash mashup needs two different finished songs");
  const caption = captionFor(req);
  let lyrics = lyricsFor(req);
  if (mode === "cover" && !lyrics && source) lyrics = source.instrumental ? "[Instrumental]" : source.lyrics.trim();
  const needsLyrics = !lyrics && !req.instrumental && mode !== "mashup";
  if (!caption && !needsLyrics) throw new PlanError("Describe the style first, Flash needs a caption");
  const clips = Math.min(maxClips, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const supplied = req.yue2.abc.trim();
  const own = mode === "cover" && source && !supplied ? ownScore(source) : "";
  const sampler = req.flash.sampler ?? settings.flash.sampler;
  const flash: FlashRequestInput = { caption, lyrics, stream: req.yue2.stream, sampler, steps: flashSamplerInfo[sampler].steps, abc: cover || (req.flash.score ?? settings.flash.score) };
  if (req.duration > 0) flash.duration = req.duration;
  if (req.bpm > 0) flash.bpm = req.bpm;
  if (req.keyscale) flash.keyscale = req.keyscale;
  if (req.timesignature) flash.timesignature = req.timesignature;
  if (supplied) flash.score = supplied;
  else if (own) flash.score = own;
  if (flash.score) flash.abc = true;
  if (Math.abs(weird - 0.5) > 0.001) flash.sampling = { music: { temperature: round4(0.85 + 0.3 * weird) } };
  const influence = req.styleInfluence / 100;
  if (Math.abs(influence - 0.5) > 0.001) flash.guidance = round4(influence > 0.5 ? 1 + 3 * (influence - 0.5) : 0.5 + influence);
  if (mode === "cover" && req.audioInfluence > 0 && settings.flash.audioInfluence && !(req.flash.rewrite && !supplied)) {
    flash.reference_guidance = flashReferenceWeight(req.audioInfluence);
    const sung = source?.instrumental ? "[Instrumental]" : (source?.lyrics.trim() ?? "");
    if (sung && words(sung) !== words(lyrics)) flash.reference_lyrics = sung;
  }
  if (req.seed >= 0) flash.seed = req.seed;
  else if (settings.advanced.seed >= 0) flash.seed = settings.advanced.seed;
  const [first, second] = mashup;
  const derived = mode === "mashup" && first && second ? `${first.title} x ${second.title}` : cover && source ? `${source.title} (Cover)` : "";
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
    extras: mode === "mashup" ? { mashup_song_ids: mashup.map((s) => s.id), score_origin: supplied ? "supplied" : "transcribed" } : cover ? { score_origin: supplied ? "supplied" : own ? "source" : "transcribed", ...(mode === "cover" && !supplied && req.flash.rewrite ? { score_rewrite: true } : {}), ...(mode === "cover" && !supplied && req.flash.melodyOnly ? { melody_only: true } : {}) } : supplied ? { score_origin: "supplied" } : {},
  };
}

const words = (text: string) => stripLyricCues(text).toLowerCase().replace(/\s+/g, " ").trim();

function ownScore(source: Song) {
  if (source.modelTier !== "flash") return "";
  try {
    const saved = JSON.parse(source.requestJson || "{}") as { abc?: unknown };
    return typeof saved.abc === "string" && /^K:/m.test(saved.abc) ? saved.abc.trim() : "";
  } catch {
    return "";
  }
}
