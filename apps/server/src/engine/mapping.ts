import { coverRanges, ditFile, lmFileFor, loraDisplayName, stemLabels, tierInfo, type AceRequestInput, type CreateRequest, type LoraFamily, type ModelTier, type Settings, type Song, type SongKind, type StemTrack, type TaskType, type TierInfo } from "@opensuno/shared";

export type LoraRef = { id: string; family: LoraFamily };

const familyModels: Record<"2b" | "xl", string> = {
  "2b": "Fast, Quality or Studio",
  xl: "one of the XL models",
};

const genderTag: Record<CreateRequest["vocalGender"], string> = {
  any: "",
  male: "male vocals",
  female: "female vocals",
};

export type Plan = {
  tier: ModelTier;
  kind: SongKind;
  taskType: TaskType;
  needsLm: boolean;
  clips: number;
  base: AceRequestInput;
  title: string;
  caption: string;
  lyrics: string;
  instrumental: boolean;
  tracks?: StemTrack[];
};

export class PlanError extends Error {}

export function captionFor(req: CreateRequest) {
  const main = (req.mode === "simple" ? req.description : req.styles).trim();
  const tag = genderTag[req.vocalGender];
  if (!tag) return main;
  return main ? `${main}, ${tag}` : tag;
}

export function lyricsFor(req: CreateRequest) {
  if (req.instrumental) return "[Instrumental]";
  return req.lyrics.trim();
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function applyLora(plan: Plan, req: CreateRequest, lora: LoraRef | null) {
  if (!req.lora || !lora) return plan;
  const family = tierInfo[plan.tier].family;
  if (lora.family === "v1") throw new PlanError(`${loraDisplayName(lora.id)} was made for ACE-Step 1.0, the engine only runs 1.5 models, drop the LoRA or pick another one`);
  if (lora.family !== "unknown" && lora.family !== family) {
    throw new PlanError(`${loraDisplayName(lora.id)} was trained for the ${lora.family === "xl" ? "XL" : "2B"} sound models, pick ${familyModels[lora.family]} or drop the LoRA`);
  }
  plan.base.adapter = lora.id;
  plan.base.adapter_scale = round2(req.lora.scale / 100);
  return plan;
}

function applyCoverTuning(base: AceRequestInput, info: TierInfo, req: CreateRequest, settings: Settings) {
  const influence = req.audioInfluence / 100;
  const style = req.styleInfluence / 100;
  const adv = settings.advanced;
  base.audio_cover_strength = round2(coverRanges.context.min + coverRanges.context.span * influence);
  base.cover_noise_strength = influence === 0 ? 0 : round2(coverRanges.noise.min + coverRanges.noise.span * influence);
  if (info.turbo) {
    if (base.cover_noise_strength === 0) return;
    const wanted = adv.steps > 0 ? adv.steps : info.steps;
    const shift = adv.shift > 0 ? adv.shift : 3;
    const level = 1 - base.cover_noise_strength;
    const kept = level / (shift - (shift - 1) * level);
    base.inference_steps = Math.min(20, Math.ceil(wanted / kept));
    return;
  }
  if (adv.guidance <= 0) base.guidance_scale = round2(5 + 5 * style);
}

function applyAdvanced(base: AceRequestInput, settings: Settings) {
  const a = settings.advanced;
  if (a.steps > 0) base.inference_steps = a.steps;
  if (a.guidance > 0) base.guidance_scale = a.guidance;
  if (a.shift > 0) base.shift = a.shift;
  if (a.solver !== "euler") base.solver = a.solver;
  if (a.seed >= 0) base.seed = a.seed;
  if (a.lmTemperature > 0) base.lm_temperature = a.lmTemperature;
  if (a.lmCfg > 0) base.lm_cfg_scale = a.lmCfg;
  base.use_cot_caption = a.useCotCaption;
}

export function planCreate(req: CreateRequest, settings: Settings, source: Song | null, lora: LoraRef | null = null): Plan {
  const tier = req.modelTier ?? settings.modelTier;
  const info = tierInfo[tier];
  const clips = Math.min(4, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const style = req.styleInfluence / 100;
  const caption = captionFor(req);
  const lyrics = lyricsFor(req);
  const base: AceRequestInput = {
    caption,
    lyrics,
    vocal_language: lyrics && lyrics !== "[Instrumental]" ? "" : settings.vocalLanguage,
    lm_temperature: Math.round((0.5 + 0.7 * weird) * 100) / 100,
    lm_cfg_scale: Math.round((1 + 3 * style) * 100) / 100,
    guidance_scale: info.turbo ? 0 : Math.round((1 + 2 * style) * 100) / 100,
    synth_model: `${ditFile(tier, settings.modelQuality)}.gguf`,
    lm_model: `${lmFileFor(settings.lmSize, settings.lmQuality)}.gguf`,
    output_format: "mp3",
    mp3_bitrate: settings.mp3Bitrate,
    task_type: "text2music",
  };
  if (req.duration > 0) base.duration = req.duration;
  applyAdvanced(base, settings);
  const plan: Plan = {
    tier,
    kind: "song",
    taskType: "text2music",
    needsLm: true,
    clips,
    base,
    title: req.title.trim(),
    caption,
    lyrics,
    instrumental: req.instrumental,
  };
  if (!req.audio || !source) return applyLora(plan, req, lora);
  return applyLora(applyAudioMode(plan, req, source, settings), req, lora);
}

function applyAudioMode(plan: Plan, req: CreateRequest, source: Song, settings: Settings): Plan {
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
    case "cover": {
      base.task_type = "cover";
      applyCoverTuning(base, tierInfo[plan.tier], req, settings);
      base.duration = source.duration;
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      if (!base.caption) base.caption = source.caption;
      const reuseLyrics = !base.lyrics && !req.instrumental;
      if (reuseLyrics) base.lyrics = source.lyrics;
      base.vocal_language = req.instrumental ? "" : reuseLyrics ? source.vocalLanguage : settings.vocalLanguage || source.vocalLanguage;
      return { ...plan, kind: "cover", taskType: "cover", needsLm: false, title: plan.title || `${source.title} (Cover)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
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
    case "replace":
      base.task_type = "repaint";
      base.repainting_start = audio.rangeStart;
      base.repainting_end = audio.rangeEnd;
      base.duration = source.duration;
      keepSourceText();
      return { ...plan, kind: "replace", taskType: "repaint", needsLm: false, title: plan.title || `${source.title} (Edit)`, caption: base.caption ?? "", lyrics: base.lyrics ?? "" };
    case "stems": {
      const tracks = [...new Set(audio.tracks)];
      if (tracks.length === 0) throw new PlanError("Pick at least one stem");
      if (!tierInfo[plan.tier].stems) throw new PlanError("Stems need a Studio model, pick one in the dialog or download it under Settings");
      base.task_type = "extract";
      base.duration = source.duration;
      base.caption = source.caption || "full mix";
      base.lyrics = source.instrumental ? "[Instrumental]" : source.lyrics;
      base.bpm = source.bpm;
      base.keyscale = source.keyscale;
      base.timesignature = source.timesignature;
      base.vocal_language = source.vocalLanguage;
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
      if (settings.advanced.shift <= 0) base.shift = 1;
      if (settings.advanced.guidance <= 0) base.guidance_scale = 1;
      return { ...plan, kind: "layer", taskType: "lego", needsLm: false, clips: 1, tracks: [track], title: source.title, caption: base.caption, lyrics: base.lyrics, instrumental: !vocal };
    }
    default:
      return plan;
  }
}

export function stemTitle(source: string, track: StemTrack, layer = false) {
  return layer ? `${source} (+ ${stemLabels[track]})` : `${source} (${stemLabels[track]})`;
}

export function titleFrom(lyrics: string, caption: string, fallback: string) {
  const line = lyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("[") && l.length <= 48);
  if (line) return line.replace(/[.,;:!?]+$/, "");
  const words = caption.split(/[,\s]+/).filter(Boolean).slice(0, 4);
  if (words.length) return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return fallback;
}
