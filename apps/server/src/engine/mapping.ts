import { autoMelody, joinLimits, joinLyrics, mashupLength, mashupLyrics, maxClips, songCodes, coverRanges, ditFile, fastStudioSteps, lmFileFor, loraDisplayName, loraFamilyLabels, sampleLimits, sampleSongLength, instrumentalParts, isVocalStem, maxCoverSteps, maxModeFactor, coverV2AutoRetention, coverV2BlendPasses, coverV2BlendSafe, coverV2KeepFor, coverV3Range, coverV3Strength, melodyFromPercent, scaledBpm, stemLabels, tierFor, tierInfo, transposeKey, turboMergeShift, type AceRequestInput, type CreateRequest, type Settings, type Song, type StemTrack, type TierInfo } from "@runo/shared";
import { captionFor, lyricsFor, PlanError, round4, type LoraRef, type Plan, type PlanExtras } from "./plan";
import { planYue2 } from "./yue2/mapping";
import { planFlash } from "./flash/mapping";

export { captionFor, lyricsFor, PlanError, round4, titleFrom, type LoraRef, type Plan, type PlanExtras, type SourceTransform } from "./plan";

const familyModels: Record<"2b" | "xl" | "flash" | "flash-dit" | "none", string> = {
  "2b": "Fast, Quality or Studio",
  xl: "one of the XL models",
  flash: "ACE Music Flash",
  "flash-dit": "ACE Music Flash",
  none: "an ACE-Step model",
};

function applyLora(plan: Plan, req: CreateRequest, lora: LoraRef | null) {
  if (!req.lora || !lora) return plan;
  const family = tierInfo[plan.tier].family;
  if (lora.family === "v1") throw new PlanError(`${loraDisplayName(lora.id)} was made for ACE-Step 1.0, the engine only runs 1.5 models, drop the LoRA or pick another one`);
  if (lora.family !== "unknown" && lora.family !== family) {
    throw new PlanError(`${loraDisplayName(lora.id)} was trained for the ${loraFamilyLabels[lora.family]} sound models, pick ${familyModels[lora.family]} or drop the LoRA`);
  }
  plan.base.adapter = lora.id;
  plan.base.adapter_scale = round4(req.lora.scale / 100);
  return plan;
}

function applyCoverTuning(base: AceRequestInput, info: TierInfo, req: CreateRequest, settings: Settings) {
  const influence = req.audioInfluence / 100;
  const style = req.styleInfluence / 100;
  const adv = settings.advanced;
  base.audio_cover_strength = round4(coverRanges.context.min + coverRanges.context.span * influence);
  base.cover_noise_strength = round4(req.cover.melody === null ? autoMelody(req.audioInfluence) : melodyFromPercent(req.cover.melody));
  if (info.turbo) {
    if (base.cover_noise_strength === 0) return;
    const wanted = base.inference_steps ?? info.steps;
    const shift = adv.shift > 0 ? adv.shift : 3;
    const level = 1 - base.cover_noise_strength;
    const kept = level / (shift - (shift - 1) * level);
    base.inference_steps = Math.min(maxCoverSteps, Math.ceil(wanted / kept));
    return;
  }
  if (adv.guidance <= 0) base.guidance_scale = round4(1 + 1.5 * style);
}

function applyCoverV2(base: AceRequestInput, req: CreateRequest, source: Song) {
  base.task_type = "cover";
  base.audio_cover_strength = 1;
  base.flow_edit = true;
  base.cover_noise_strength = 0;
  base.flow_edit_source_caption = source.caption;
  base.flow_edit_source_lyrics = source.lyrics.trim() ? source.lyrics : "[Instrumental]";
  base.flow_edit_n_min = round4(coverV2KeepFor(req.cover.melody ?? coverV2AutoRetention));
  base.flow_edit_n_max = 0.5;
  const style = req.styleInfluence / 100;
  base.flow_edit_strength = round4(style <= 0.5 ? 1 + style : 1.5 + (style - 0.5) * 0.5);
  const guidance = req.cover.guidance ?? 0;
  base.guidance_scale = guidance > 1 ? guidance : 0;
  const boost = req.cover.styleBoost ?? 1;
  if (boost > 1) base.style_boost = boost;
  const blend = req.cover.blend ?? 0;
  if (blend > 0) base.flow_edit_restart = round4(Math.min(blend, coverV2BlendSafe) / 100);
  const passes = coverV2BlendPasses(blend);
  if (passes > 1) base.flow_edit_restart_repeats = passes;
}

function applyAdvanced(base: AceRequestInput, settings: Settings, seed: number) {
  const a = settings.advanced;
  if (a.steps > 0) base.inference_steps = a.steps;
  if (a.guidance > 0) base.guidance_scale = a.guidance;
  if (a.shift > 0) base.shift = a.shift;
  if (a.solver !== "euler") base.solver = a.solver;
  if (seed >= 0) base.seed = seed;
  else if (a.seed >= 0) base.seed = a.seed;
  if (a.lmTemperature > 0) base.lm_temperature = a.lmTemperature;
  if (a.lmCfg > 0) base.lm_cfg_scale = a.lmCfg;
  base.use_cot_caption = a.useCotCaption;
  if (a.dcwMode !== "off" && a.dcwScaler > 0) {
    base.dcw_mode = a.dcwMode;
    base.dcw_scaler = a.dcwScaler;
    if (a.dcwMode === "double") base.dcw_high_scaler = a.dcwHighScaler;
  }
  if (a.customTimesteps.trim()) base.custom_timesteps = a.customTimesteps.replace(/\s+/g, "");
  if (a.latentShift !== 0) base.latent_shift = a.latentShift;
  if (a.latentRescale !== 1) base.latent_rescale = a.latentRescale;
}

export function planCreate(req: CreateRequest, settings: Settings, source: Song | null, lora: LoraRef | null = null, partner: Song | null = null, mashup: Song[] = [], reference: Song | null = null, ditLora: LoraRef | null = null): Plan {
  const tier = req.modelTier ?? settings.modelTier;
  const info = tierFor(tier, req.customModel ?? settings.customModel);
  if (info.engine === "yue2") return planYue2(req, settings, source, lora, tier, mashup);
  if (info.engine === "flash") return planFlash(req, settings, source, tier, mashup, reference, lora, ditLora);
  const clips = Math.min(maxClips, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const style = req.styleInfluence / 100;
  const caption = captionFor(req);
  const lyrics = lyricsFor(req);
  const base: AceRequestInput = {
    caption,
    lyrics,
    vocal_language: lyrics && lyrics !== "[Instrumental]" ? "" : settings.vocalLanguage,
    lm_temperature: round4(0.5 + 0.7 * weird),
    lm_cfg_scale: round4(1 + 3 * style),
    guidance_scale: info.turbo ? 0 : round4(1 + 2 * style),
    synth_model: `${ditFile(tier, settings.modelQuality)}.gguf`,
    lm_model: `${lmFileFor(settings.lmSize, settings.lmQuality)}.gguf`,
    output_format: "wav16",
    mp3_bitrate: settings.mp3Bitrate,
    task_type: "text2music",
  };
  if (req.duration > 0) base.duration = req.duration;
  if (req.bpm > 0) base.bpm = req.bpm;
  if (req.keyscale) base.keyscale = req.keyscale;
  if (req.timesignature) base.timesignature = req.timesignature;
  if (req.excludeStyles.trim()) base.lm_negative_prompt = req.excludeStyles.trim();
  if (info.turboMerge) {
    base.inference_steps = info.steps;
    base.shift = turboMergeShift;
  }
  if (settings.fastStudio && info.stems && !info.turbo) base.inference_steps = fastStudioSteps;
  applyAdvanced(base, settings, req.seed);
  if (info.turbo && !req.audio && req.guidance !== null && req.guidance > 1) base.guidance_scale = req.guidance;
  const max = req.maxMode && info.turbo && settings.advanced.steps <= 0;
  if (max) base.inference_steps = info.steps * maxModeFactor;
  const plan: Plan = {
    tier,
    engine: "ace",
    kind: "song",
    taskType: "text2music",
    needsLm: true,
    clips,
    base,
    yue2: null,
    needsLyrics: false,
    title: req.title.trim(),
    caption,
    lyrics,
    instrumental: req.instrumental,
  };
  const done = applyLora(!req.audio || !source ? plan : applyAudioMode(plan, req, source, settings, partner, mashup), req, lora);
  return max ? { ...done, extras: { ...done.extras, max_mode: true } } : done;
}

function applyAudioMode(plan: Plan, req: CreateRequest, source: Song, settings: Settings, partner: Song | null, mashup: Song[]): Plan {
  const audio = req.audio as NonNullable<CreateRequest["audio"]>;
  const base = plan.base;
  const keepSourceText = () => {
    if (!base.caption) base.caption = source.caption;
    if (!base.lyrics) base.lyrics = source.lyrics;
    base.bpm = source.bpm;
    base.keyscale = source.keyscale;
    base.timesignature = source.timesignature;
    base.vocal_language = source.vocalLanguage;
  };
  switch (audio.mode) {
    case "cover":
    case "cover-v2": {
      const v2 = audio.mode === "cover-v2";
      if (v2) applyCoverV2(base, req, source);
      else {
        base.task_type = req.cover.detail ? "cover-nofsq" : "cover";
        applyCoverTuning(base, tierFor(plan.tier, req.customModel ?? settings.customModel), req, settings);
      }
      const taskType = base.task_type ?? "cover";
      const tempoPercent = req.cover.tempo ?? 100;
      const tempo = tempoPercent / 100;
      base.duration = Math.round((source.duration / tempo) * 100) / 100;
      const meta = { bpm: scaledBpm(source.bpm, tempoPercent), keyscale: transposeKey(source.keyscale, req.cover.pitch), timesignature: source.timesignature };
      base.bpm = settings.advanced.coverTempo && !v2 ? meta.bpm : 0;
      base.keyscale = settings.advanced.coverKey && !v2 ? meta.keyscale : "";
      base.timesignature = settings.advanced.coverTempo && !v2 ? meta.timesignature : "";
      if (!base.caption) base.caption = source.caption;
      const reuseLyrics = !base.lyrics && !req.instrumental;
      if (reuseLyrics) base.lyrics = source.lyrics;
      base.vocal_language = req.instrumental ? "" : reuseLyrics ? source.vocalLanguage : settings.vocalLanguage || source.vocalLanguage;
      const extras: PlanExtras = {};
      if (req.cover.pitch !== 0) extras.pitch_shift = req.cover.pitch;
      if (tempoPercent !== 100) extras.tempo_scale = tempo;
      const transform = req.cover.pitch !== 0 || tempoPercent !== 100 ? { pitch: req.cover.pitch, tempo } : undefined;
      return { ...plan, kind: "cover", taskType, needsLm: false, title: plan.title || `${source.title} (${v2 ? "Cover V2" : "Cover"})`, caption: base.caption ?? "", lyrics: base.lyrics ?? "", transform, extras, meta };
    }
    case "cover-v3": {
      base.task_type = "remake";
      if (!base.caption) base.caption = source.caption;
      const reuseLyrics = !base.lyrics && !req.instrumental;
      if (reuseLyrics) base.lyrics = source.lyrics;
      base.source_lyrics = source.lyrics.trim() && !source.instrumental ? source.lyrics : "[Instrumental]";
      const range = coverV3Range(source.duration, source.lyrics, base.lyrics ?? "");
      base.duration = req.duration > 0 ? req.duration : range.auto;
      if (audio.order === "before") base.remake_before = true;
      if (audio.influence < 100) base.audio_cover_strength = coverV3Strength(audio.influence);
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      base.vocal_language = req.instrumental ? "" : reuseLyrics ? source.vocalLanguage : settings.vocalLanguage || source.vocalLanguage;
      const meta = { bpm: source.bpm, keyscale: source.keyscale, timesignature: source.timesignature };
      const lengthPick = req.duration > 0 ? undefined : { min: range.min, max: range.max };
      return { ...plan, kind: "cover", taskType: "remake", needsLm: false, title: plan.title || `${source.title} (Cover V3)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "", meta, lengthPick };
    }
    case "remix": {
      base.task_type = "text2music";
      if (!base.caption) base.caption = source.caption;
      const reuseLyrics = !base.lyrics && !req.instrumental;
      if (reuseLyrics) base.lyrics = source.lyrics.trim() && !source.instrumental ? source.lyrics : "[Instrumental]";
      base.vocal_language = req.instrumental ? "" : reuseLyrics ? source.vocalLanguage : settings.vocalLanguage || source.vocalLanguage;
      base.duration = req.duration > 0 ? req.duration : source.duration;
      base.lm_source_bpm = source.bpm;
      base.lm_source_keyscale = source.keyscale;
      return { ...plan, kind: "song", taskType: "text2music", needsLm: true, remix: true, title: plan.title || `${source.title} (Composer Remix)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    }
    case "remaster":
      base.task_type = "cover-nofsq";
      base.audio_cover_strength = 0.35;
      base.duration = source.duration;
      keepSourceText();
      return { ...plan, kind: "remaster", taskType: "cover-nofsq", needsLm: false, title: plan.title || `${source.title} (Remaster)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    case "extend": {
      const extendBy = audio.extendBy || settings.extendSeconds;
      base.task_type = "repaint";
      base.repainting_start = source.duration;
      base.repainting_end = source.duration + extendBy;
      base.duration = source.duration + extendBy;
      keepSourceText();
      return { ...plan, kind: "extend", taskType: "repaint", needsLm: false, title: plan.title || `${source.title} (Extended)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    }
    case "rerender": {
      const codes = songCodes(source.requestJson);
      base.duration = source.duration;
      keepSourceText();
      if (codes) {
        base.task_type = "text2music";
        base.audio_codes = codes;
      } else {
        base.task_type = "cover";
        base.audio_cover_strength = 1;
        base.cover_noise_strength = 0;
      }
      const taskType = base.task_type;
      return { ...plan, kind: "song", taskType, needsLm: false, title: plan.title || `${source.title} (New Render)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    }
    case "mashup": {
      const parts = audio.parts.map((p) => ({ ...p, song: mashup.find((s) => s.id === p.songId) as Song }));
      base.task_type = "cover";
      applyCoverTuning(base, tierFor(plan.tier, req.customModel ?? settings.customModel), req, settings);
      keepSourceText();
      base.bpm = 0;
      base.keyscale = "";
      base.timesignature = "";
      base.duration = round4(mashupLength(parts));
      if (!req.lyrics.trim() || req.instrumental) base.lyrics = req.instrumental ? "[Instrumental]" : mashupLyrics(parts.map((p) => ({ ...p, lyrics: p.song.lyrics, instrumental: p.song.instrumental, duration: p.song.duration })));
      const names = [...new Set(parts.map((p) => p.song.title))];
      const title = names.length === 2 ? `${names[0]} x ${names[1]}` : `${source.title} (Mashup)`;
      const meta = { bpm: source.bpm, keyscale: source.keyscale, timesignature: source.timesignature };
      const extras: PlanExtras = { mashup_song_ids: [...new Set(parts.map((p) => p.songId))] };
      return { ...plan, kind: "cover", taskType: "cover", needsLm: false, title: plan.title || title, caption: base.caption ?? "", lyrics: base.lyrics ?? "", extras, meta };
    }
    case "join": {
      if (!partner) throw new PlanError("Pick the song that comes next");
      const bridge = round4(audio.bridge);
      const seam = source.duration;
      keepSourceText();
      if (!req.lyrics.trim() || req.instrumental) base.lyrics = req.instrumental ? "[Instrumental]" : joinLyrics(source.lyrics, partner.lyrics);
      base.task_type = "repaint";
      base.repainting_start = round4(Math.max(0, seam - joinLimits.blend));
      base.repainting_end = round4(seam + bridge + joinLimits.blend);
      base.duration = round4(seam + bridge + partner.duration);
      return { ...plan, kind: "extend", taskType: "repaint", needsLm: false, title: plan.title || `${source.title} + ${partner.title}`, caption: base.caption ?? "", lyrics: base.lyrics ?? "", join: { first: source.id, second: partner.id, bridge } };
    }
    case "prepend": {
      const extendBy = audio.extendBy || settings.extendSeconds;
      base.task_type = "repaint";
      base.repainting_start = -extendBy;
      base.repainting_end = 0;
      base.duration = source.duration + extendBy;
      keepSourceText();
      return { ...plan, kind: "extend", taskType: "repaint", needsLm: false, title: plan.title || `${source.title} (Intro)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    }
    case "replace":
      base.task_type = "repaint";
      base.repainting_start = audio.rangeStart;
      base.repainting_end = audio.rangeEnd;
      base.duration = source.duration;
      keepSourceText();
      return { ...plan, kind: "replace", taskType: "repaint", needsLm: false, title: plan.title || `${source.title} (Edit)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    case "sample": {
      const start = Math.max(0, Math.min(audio.rangeStart, source.duration));
      const end = Math.min(audio.rangeEnd || source.duration, source.duration);
      const slice = end - start;
      if (slice < sampleLimits.min) throw new PlanError("Pick at least a second of the song to sample");
      const length = req.duration > 0 ? req.duration : sampleSongLength(slice);
      if (length < slice + 5) throw new PlanError("Make the song at least a few seconds longer than the sample");
      if (!req.instrumental && !base.lyrics) throw new PlanError("Write lyrics for the new song, or turn on Instrumental");
      const loop = audio.placement === "loop";
      base.duration = length;
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      if (loop) {
        base.task_type = "cover";
        applyCoverTuning(base, tierFor(plan.tier, req.customModel ?? settings.customModel), req, settings);
      } else {
        base.task_type = "repaint";
        base.repainting_start = round4(slice);
        base.repainting_end = length;
      }
      const taskType = base.task_type;
      const meta = { bpm: source.bpm, keyscale: source.keyscale, timesignature: source.timesignature };
      return { ...plan, kind: "sample", taskType, needsLm: false, title: plan.title || `${source.title} (Sample)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "", sample: { start: round4(start), end: round4(end), length, loop }, meta };
    }
    case "stems": {
      const tracks = [...new Set(audio.tracks)];
      if (tracks.length === 0) throw new PlanError("Pick at least one stem");
      if (!tierInfo[plan.tier].stems) throw new PlanError("Extracting with a model needs a Studio model, pick one in the dialog or switch to the UVR models");
      if (tierFor(plan.tier, req.customModel ?? settings.customModel).turboMerge) throw new PlanError("Turbo Studio models cannot pull parts out of a song, they hand back the whole mix. Use XL Studio or the UVR models");
      base.task_type = "extract";
      base.duration = source.duration;
      base.caption = source.caption || "full mix";
      base.lyrics = source.instrumental ? "[Instrumental]" : source.lyrics;
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      base.vocal_language = source.vocalLanguage;
      base.shift ??= 1;
      if (settings.advanced.guidance <= 0) base.guidance_scale = 1;
      return { ...plan, kind: "stem", taskType: "extract", needsLm: false, clips: tracks.length, tracks, title: source.title, caption: base.caption, lyrics: base.lyrics, instrumental: source.instrumental };
    }
    case "add-stem": {
      const track = audio.tracks[0];
      if (!track) throw new PlanError("Pick which part to add");
      if (!tierInfo[plan.tier].stems) throw new PlanError("Adding a part needs a Studio model, pick one in the dialog or download it under Settings");
      const vocal = track === "vocals" || track === "backing_vocals";
      if (!req.styles.trim()) throw new PlanError("Describe the part you want to add");
      if (vocal && !req.lyrics.trim()) throw new PlanError("Write the lyrics the new vocal should sing");
      base.task_type = "lego";
      base.track = track;
      base.caption = req.styles.trim();
      base.lyrics = vocal ? req.lyrics.trim() : "[Instrumental]";
      base.duration = source.duration;
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      base.vocal_language = vocal ? settings.vocalLanguage || source.vocalLanguage : "";
      base.shift ??= 1;
      if (settings.advanced.guidance <= 0) base.guidance_scale = 1;
      const caption = [source.caption, base.caption].filter(Boolean).join(", ");
      const lyrics = vocal && source.instrumental ? base.lyrics : source.lyrics;
      return { ...plan, kind: "layer", taskType: "lego", needsLm: false, clips: 1, tracks: [track], title: source.title, caption, lyrics, instrumental: source.instrumental && !vocal };
    }
    case "edit-instruments": {
      if (!tierInfo[plan.tier].stems) throw new PlanError("Adding an instrumental needs a Studio model, pick one in the dialog or download it under Settings");
      if (source.instrumental || !source.lyrics.trim() || source.lyrics.trim() === "[Instrumental]") throw new PlanError("This song has no vocals to build an instrumental under");
      const parts = audio.tracks.length ? audio.tracks : instrumentalParts;
      base.task_type = "complete";
      base.track = parts.map((t) => t.toUpperCase()).join(" | ");
      base.caption = req.styles.trim() || source.caption;
      base.lyrics = source.lyrics;
      base.duration = source.duration;
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      base.vocal_language = source.vocalLanguage;
      base.shift ??= 1;
      if (settings.advanced.guidance <= 0) base.guidance_scale = 1;
      const meta = { bpm: source.bpm, keyscale: source.keyscale, timesignature: source.timesignature };
      const vocalsOnly = !(source.kind === "stem" && source.track && isVocalStem(source.track));
      return { ...plan, kind: "layer", taskType: "complete", needsLm: false, title: plan.title || `${source.title} (New Instrumental)`, caption: base.caption, lyrics: base.lyrics, vocalsOnly, meta };
    }
    case "continue":
      throw new PlanError("Continue Melody runs on YuE2, pick a YuE2 model");
    default:
      return plan;
  }
}

export function stemTitle(source: string, track: StemTrack, layer = false) {
  return layer ? `${source} (+ ${stemLabels[track]})` : `${source} (${stemLabels[track]})`;
}
