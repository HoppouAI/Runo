import { maxClips, tierInfo, type CreateRequest, type ModelTier, type Settings, type Song, type Yue2RequestInput } from "@runo/shared";
import { resolveYue2Model } from "../../setup/yue2-manifest";
import { captionFor, lyricsFor, PlanError, round4, titleFrom, type LoraRef, type Plan } from "../plan";

const modeLabels: Record<string, string> = {
  "cover-v2": "Cover V2",
  "cover-v3": "Cover V3",
  remix: "Composer Remix",
  mashup: "Mashup",
  remaster: "Remaster",
  extend: "Extend",
  sample: "Sample",
  replace: "Replace Section",
  stems: "stems",
  "add-stem": "adding a part",
};

export function planYue2(req: CreateRequest, settings: Settings, source: Song | null, _lora: LoraRef | null, tier: ModelTier): Plan {
  if (req.lora) throw new PlanError("LoRAs only work with the ACE-Step models, drop the LoRA or pick another model");
  if (req.voiceId) throw new PlanError("YuE2 has no voice input, its singer comes from the style prompt. Remove the voice or pick an ACE-Step model");
  const cover = !!req.audio && !!source;
  if (cover && req.audio?.mode !== "cover") {
    throw new PlanError(`${tierInfo[tier].label} only creates songs and covers, pick an ACE-Step model for ${modeLabels[req.audio?.mode ?? ""] ?? "that edit"}`);
  }
  const style = captionFor(req);
  let lyrics = lyricsFor(req);
  if (cover && !lyrics && source) lyrics = source.instrumental ? "[Instrumental]" : source.lyrics.trim();
  const needsLyrics = !lyrics && !req.instrumental;
  const clips = req.yue2.revisionId ? 1 : Math.min(maxClips, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const influence = req.styleInfluence / 100;
  const model = resolveYue2Model(settings.modelQuality);
  const supplied = req.yue2.abc.trim();
  const picked = req.yue2.cot ?? settings.yue2.cot;
  const cot = cover ? (req.yue2.cot === "full" ? "full" : "melody") : supplied && picked === "off" ? "full" : picked;
  const yue2: Yue2RequestInput = {
    style,
    lyrics,
    cot,
    abc: supplied,
    ode_steps: req.yue2.steps ?? settings.yue2.steps,
    output_format: "wav16",
    mp3_bitrate: settings.mp3Bitrate,
    model,
    cfg_scale: influence > 0.5 ? round4(1 + 0.6 * (influence - 0.5)) : null,
  };
  if (req.yue2.stream) yue2.stream = true;
  if (settings.yue2.solver !== "midpoint") yue2.solver = settings.yue2.solver;
  if (Math.abs(weird - 0.5) > 0.001) yue2.semantic_sampling = { temperature: round4(0.85 + 0.3 * weird) };
  if (req.seed >= 0) yue2.seed = req.seed;
  else if (settings.advanced.seed >= 0) yue2.seed = settings.advanced.seed;
  const title = req.title.trim() || (cover && source ? `${source.title} (Cover)` : lyrics && lyrics !== "[Instrumental]" ? titleFrom(lyrics, style, "") : "");
  return {
    tier,
    engine: "yue2",
    kind: cover ? "cover" : "song",
    taskType: cover ? "cover" : "text2music",
    needsLm: false,
    clips,
    base: {
      caption: style,
      lyrics,
      synth_model: `${model}.gguf`,
      task_type: cover ? "cover" : "text2music",
      duration: cover && source ? source.duration : 0,
      vocal_language: settings.vocalLanguage,
      seed: yue2.seed ?? -1,
    },
    yue2,
    needsLyrics,
    title,
    caption: style,
    lyrics,
    instrumental: req.instrumental || lyrics === "[Instrumental]",
    extras: { score_origin: supplied ? "supplied" : cover ? (req.yue2.arrange === "rearranged" ? "planned" : "transcribed") : cot === "off" ? "none" : "planned", ...(req.yue2.revisionId ? { revision_id: req.yue2.revisionId } : {}), ...(cover && !supplied ? { cover_arrangement: req.yue2.arrange } : {}), ...(cover ? { lyric_fit: req.yue2.lyricFit } : {}) },
  };
}

export function abcMetadata(abc: string) {
  const tempo = /^Q:\s*(?:\d+\/\d+\s*=\s*)?(\d+)/m.exec(abc);
  const key = /^K:\s*([A-Ga-g][#b]?\s*\w*)/m.exec(abc);
  const meter = /^M:\s*(\d+)\/(\d+)/m.exec(abc);
  return {
    bpm: tempo ? Number(tempo[1]) : 0,
    keyscale: key ? tidyKey(key[1] ?? "") : "",
    timesignature: meter ? String(meter[1]) : "",
  };
}

function tidyKey(raw: string) {
  const text = raw.trim();
  const match = /^([A-Ga-g][#b]?)\s*(m|min|minor|maj|major|dor|mix|lyd|phr|loc)?/i.exec(text);
  if (!match) return text;
  const note = (match[1] ?? "").charAt(0).toUpperCase() + (match[1] ?? "").slice(1);
  const mode = (match[2] ?? "").toLowerCase();
  if (mode === "m" || mode === "min" || mode === "minor") return `${note} minor`;
  if (!mode || mode === "maj" || mode === "major") return `${note} major`;
  return `${note} ${mode}`;
}
