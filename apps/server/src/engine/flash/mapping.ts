import { flashKeepLimits, flashRecordingNoise, flashReferenceWeight, flashRemixWeight, flashSamplerInfo, loraDisplayName, loraFamilyLabels, maxClips, sampleSongLength, stripLyricCues, tierInfo, type CreateRequest, type FlashKeep, type FlashRequestInput, type ModelTier, type Settings, type Song } from "@runo/shared";
import { captionFor, lyricsFor, PlanError, round4, titleFrom, type LoraRef, type Plan } from "../plan";

function keepFor(req: CreateRequest, settings: Settings, source: Song | null, reference: Song | null): FlashKeep | null {
  const audio = req.audio;
  if (audio && source && audio.mode === "extend") {
    const picked = audio.rangeEnd > 0 && audio.rangeEnd < source.duration - 0.5;
    const end = picked ? audio.rangeEnd : source.duration;
    if (end < flashKeepLimits.min) throw new PlanError(`Keep at least ${flashKeepLimits.min} seconds of the song to continue from`);
    return { mode: "extend", songId: source.id, start: 0, end: round4(end), auto: !picked, add: audio.extendBy || settings.extendSeconds };
  }
  if (audio && source && audio.mode === "sample") {
    const start = Math.max(0, Math.min(audio.rangeStart, source.duration));
    const end = Math.min(audio.rangeEnd || source.duration, source.duration);
    const slice = end - start;
    if (slice < flashKeepLimits.min) throw new PlanError(`Pick at least ${flashKeepLimits.min} seconds of the song to start from`);
    const length = req.duration > 0 ? req.duration : sampleSongLength(slice);
    if (length < slice + 5) throw new PlanError("Make the song at least a few seconds longer than the sample");
    return { mode: "sample", songId: source.id, start: round4(start), end: round4(end), auto: false, add: round4(length - slice) };
  }
  if (audio && source && audio.mode === "replace") {
    const start = Math.max(0, Math.min(audio.rangeStart, source.duration));
    const end = Math.min(audio.rangeEnd || source.duration, source.duration);
    if (end - start < flashKeepLimits.gapMin) throw new PlanError(`Pick at least ${flashKeepLimits.gapMin} seconds to replace`);
    if (end - start > flashKeepLimits.gapMax) throw new PlanError(`Flash replaces up to ${flashKeepLimits.gapMax} seconds at a time, pick a shorter part`);
    if (end > source.duration - flashKeepLimits.after) throw new PlanError("Leave a few seconds after the part to replace, to redo the ending use Extend");
    return { mode: "replace", songId: source.id, start: round4(start), end: round4(end), auto: false, add: 0 };
  }
  if (!audio && reference) return { mode: "voice", songId: reference.id, start: 0, end: 0, auto: true, add: req.duration > 0 ? req.duration : 0 };
  return null;
}

function applyStyle(flash: FlashRequestInput, req: CreateRequest) {
  const influence = req.styleInfluence / 100;
  if (Math.abs(influence - 0.5) > 0.001) flash.guidance = round4(influence > 0.5 ? 1 + 3 * (influence - 0.5) : 0.5 + influence);
  const exclude = req.excludeStyles.trim();
  if (!exclude) return;
  flash.guidance_exclude = exclude;
  flash.guidance = Math.max(flash.guidance ?? 1, excludeGuidance);
}

const excludeGuidance = 1.5;

function applyLora(flash: FlashRequestInput, req: CreateRequest, lora: LoraRef | null) {
  if (!req.lora || !lora) return;
  if (lora.family !== "flash") throw new PlanError(`${loraDisplayName(lora.id)} was made for the ${loraFamilyLabels[lora.family]} sound models, not ACE Music Flash, drop the LoRA or pick another model`);
  if (req.lora.scale <= 0) return;
  flash.lora = lora.id;
  flash.lora_scale = round4(req.lora.scale / 100);
  addTrigger(flash, lora);
}

function applyDitLora(flash: FlashRequestInput, req: CreateRequest, lora: LoraRef | null) {
  if (!req.ditLora || !lora) return;
  if (lora.family !== "flash-dit") throw new PlanError(`${loraDisplayName(lora.id)} was not made for Flash's DiT, pick it in the LoRA row instead or drop it`);
  if (req.ditLora.scale <= 0) return;
  flash.dit_lora = lora.id;
  flash.dit_lora_scale = round4(req.ditLora.scale / 100);
  addTrigger(flash, lora);
}

function addTrigger(flash: FlashRequestInput, lora: LoraRef) {
  const trigger = lora.trigger?.trim().replace(/,$/, "") ?? "";
  if (trigger && !flash.caption.toLowerCase().includes(trigger.toLowerCase())) flash.caption = `${trigger}, ${flash.caption}`;
}

export function planFlash(req: CreateRequest, settings: Settings, source: Song | null, tier: ModelTier, mashup: Song[] = [], reference: Song | null = null, lora: LoraRef | null = null, ditLora: LoraRef | null = null): Plan {
  const plan = planFlashBase(req, settings, source, tier, mashup, reference);
  if (plan.flash) {
    applyLora(plan.flash, req, lora);
    applyDitLora(plan.flash, req, ditLora);
  }
  return plan;
}

function planFlashBase(req: CreateRequest, settings: Settings, source: Song | null, tier: ModelTier, mashup: Song[], reference: Song | null): Plan {
  const keep = keepFor(req, settings, source, reference);
  const cover = !!req.audio && !!source && !keep;
  const mode = cover ? (req.audio?.mode ?? "cover") : null;
  if (mode && mode !== "cover" && mode !== "mashup") throw new PlanError(`${tierInfo[tier].label} only creates songs, covers, mashups, extends, samples and section replaces right now, pick another model for that edit`);
  if (mode === "mashup" && mashup.length !== 2) throw new PlanError("A Flash mashup needs two different finished songs");
  const from = keep?.mode === "voice" ? reference : keep ? source : null;
  const caption = captionFor(req) || (keep?.mode === "extend" || keep?.mode === "replace" ? (source?.caption.trim() ?? "") : "");
  let lyrics = lyricsFor(req);
  if ((mode === "cover" || keep?.mode === "extend" || keep?.mode === "replace") && !lyrics && source) lyrics = source.instrumental ? "[Instrumental]" : source.lyrics.trim();
  const needsLyrics = !lyrics && !req.instrumental && mode !== "mashup";
  if (!caption && !needsLyrics) throw new PlanError("Describe the style first, Flash needs a caption");
  const clips = Math.min(maxClips, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const supplied = req.yue2.abc.trim();
  const given = /^K:/m.test(req.flash.sourceScore) ? req.flash.sourceScore.trim() : "";
  const own = mode === "cover" && source && !supplied ? given || ownScore(source) : "";
  const sampler = req.flash.sampler ?? settings.flash.sampler;
  const flash: FlashRequestInput = { caption, lyrics, guidance_within: true, stream: req.yue2.stream, sampler: flashSamplerInfo[sampler].engine, steps: flashSamplerInfo[sampler].steps, abc: !keep && (cover || (req.flash.score ?? settings.flash.score)), ...((req.flash.dehiss ?? settings.flash.dehiss) > 0 ? { dehiss: req.flash.dehiss ?? settings.flash.dehiss } : {}), loops: settings.flash.loops };
  if (req.flash.keepStyle) flash.keep_caption = true;
  if (req.duration > 0) flash.duration = req.duration;
  if (keep && keep.add > 0) flash.duration = round4(keep.end - keep.start + keep.add);
  if (req.bpm > 0) flash.bpm = req.bpm;
  else if (from && from.bpm > 0) flash.bpm = from.bpm;
  if (req.keyscale) flash.keyscale = req.keyscale;
  else if (from?.keyscale) flash.keyscale = from.keyscale;
  if (req.timesignature) flash.timesignature = req.timesignature;
  else if (from?.timesignature) flash.timesignature = from.timesignature;
  if (keep) return keepPlan(req, settings, tier, keep, flash, source, clips, needsLyrics);
  const remix = mode === "cover" && !!source && req.flash.remix && !supplied;
  const scoreFree = mode === "cover" && !!source && req.flash.skipScore && !supplied && !remix;
  if (remix || (mode === "mashup" && !supplied)) {
    const weight = flashRemixWeight(req.flash.remixInfluence);
    if (weight > 1) flash.prior_guidance = weight;
  }
  if (supplied) flash.score = supplied;
  else if (own && !scoreFree) flash.score = own;
  if (flash.score) flash.abc = true;
  if (scoreFree) {
    flash.abc = false;
    if (!flash.duration) flash.duration = round4(source.duration);
  }
  if (Math.abs(weird - 0.5) > 0.001) flash.sampling = { music: { temperature: round4(0.85 + 0.3 * weird) } };
  applyStyle(flash, req);
  if (mode === "cover" && req.audioInfluence > 0 && settings.flash.audioInfluence && (scoreFree || !(req.flash.rewrite && !supplied))) {
    flash.reference_guidance = flashReferenceWeight(req.audioInfluence);
    const sung = source?.instrumental ? "[Instrumental]" : (source?.lyrics.trim() ?? "");
    if (sung && words(sung) !== words(lyrics)) flash.reference_lyrics = sung;
  }
  if (mode === "cover" && source && req.flash.recording > 0 && !req.flash.rewrite && !remix) {
    flash.init_noise = flashRecordingNoise(req.flash.recording);
    flash.duration = round4(source.duration);
    delete flash.bpm;
    delete flash.keyscale;
  }
  if (req.seed >= 0) flash.seed = req.seed;
  else if (settings.advanced.seed >= 0) flash.seed = settings.advanced.seed;
  const remixSwitches = { ...(req.flash.remixLyrics ? { remix_lyrics: true } : {}), ...(req.flash.remixNoScore ? { remix_no_score: true } : {}), ...(remix && req.flash.remixSinger ? { remix_singer: true } : {}) };
  const originalBpm = req.flash.originalBpm && !flash.bpm && !flash.init_noise ? { original_bpm: true } : {};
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
    extras: mode === "mashup" ? { mashup_song_ids: mashup.map((s) => s.id), score_origin: supplied ? "supplied" : "transcribed", ...(supplied ? {} : remixSwitches) } : cover && scoreFree ? { score_origin: "none", reference_cover: true, ...originalBpm } : cover ? { score_origin: supplied ? "supplied" : own ? "source" : "transcribed", ...(remix ? { remix: true, ...remixSwitches, ...originalBpm } : {}), ...(mode === "cover" && !supplied && !remix && req.flash.rewrite ? { score_rewrite: true } : {}), ...(mode === "cover" && !supplied && req.flash.melodyOnly ? { melody_only: true } : {}) } : supplied ? { score_origin: "supplied" } : {},
  };
}

function keepPlan(req: CreateRequest, settings: Settings, tier: ModelTier, keep: FlashKeep, flash: FlashRequestInput, source: Song | null, clips: number, needsLyrics: boolean): Plan {
  const weird = req.weirdness / 100;
  if (Math.abs(weird - 0.5) > 0.001) flash.sampling = { music: { temperature: round4(0.85 + 0.3 * weird) } };
  applyStyle(flash, req);
  if (req.audioInfluence > 0 && settings.flash.audioInfluence) flash.reference_guidance = flashReferenceWeight(req.audioInfluence);
  if (keep.mode === "sample") {
    flash.abc = true;
    const weight = flashRemixWeight(req.flash.remixInfluence);
    if (weight > 1) flash.prior_guidance = weight;
  }
  if (req.seed >= 0) flash.seed = req.seed;
  else if (settings.advanced.seed >= 0) flash.seed = settings.advanced.seed;
  const { caption, lyrics } = flash;
  const derived = !source ? "" : keep.mode === "extend" ? `${source.title} (Extended)` : keep.mode === "sample" ? `${source.title} (Sample)` : keep.mode === "replace" ? `${source.title} (Edit)` : "";
  const title = req.title.trim() || derived || (lyrics && lyrics !== "[Instrumental]" ? titleFrom(lyrics, caption, "") : "");
  return {
    tier,
    engine: "flash",
    kind: keep.mode === "voice" ? "song" : keep.mode,
    taskType: "text2music",
    needsLm: false,
    clips,
    base: { caption, lyrics, synth_model: "ace-music-v1-flash", task_type: "text2music", duration: flash.duration ?? 0, vocal_language: settings.vocalLanguage, seed: flash.seed ?? -1 },
    yue2: null,
    flash,
    flashKeep: keep,
    needsLyrics,
    title,
    caption,
    lyrics,
    instrumental: req.instrumental || lyrics === "[Instrumental]",
    extras: { score_origin: "none" },
  };
}

const words = (text: string) => stripLyricCues(text).toLowerCase().replace(/\s+/g, " ").trim();

export function ownScore(source: Song) {
  if (source.modelTier !== "flash") return "";
  try {
    const saved = JSON.parse(source.requestJson || "{}") as { abc?: unknown };
    return typeof saved.abc === "string" && /^K:/m.test(saved.abc) ? saved.abc.trim() : "";
  } catch {
    return "";
  }
}
