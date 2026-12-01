import { maxClips, tierInfo, yue2Files, yue2SliderLabels, yue2SliderLimit, yue2WriterLabels, type CreateRequest, type ModelTier, type Settings, type Song, type Yue2RequestInput } from "@runo/shared";
import { resolveYue2Model, yue2ModelInstalled, yue2SliderModel } from "../../setup/yue2-manifest";
import { writerReady } from "../../assist/score-writer";
import { captionFor, lyricsFor, PlanError, round4, titleFrom, type LoraRef, type Plan, type PlanExtras } from "../plan";

const modeLabels: Record<string, string> = {
  "cover-v2": "Cover V2",
  "cover-v3": "Cover V3",
  remix: "Composer Remix",
  remaster: "Remaster",
  extend: "Extend",
  sample: "Sample",
  replace: "Replace Section",
  stems: "stems",
  "add-stem": "adding a part",
};

const yue2Modes = new Set(["cover", "mashup", "continue"]);

export function planYue2(req: CreateRequest, settings: Settings, source: Song | null, _lora: LoraRef | null, tier: ModelTier, mashup: Song[] = []): Plan {
  const cover = !!req.audio && !!source;
  const mode = cover ? (req.audio?.mode ?? "cover") : null;
  if (mode && !yue2Modes.has(mode)) {
    throw new PlanError(`${tierInfo[tier].label} only creates songs, covers, mashups and melody continuations, pick an ACE-Step model for ${modeLabels[mode] ?? "that edit"}`);
  }
  if (mode === "mashup" && mashup.length !== 2) throw new PlanError("A YuE2 mashup needs two different finished songs");
  const style = captionFor(req);
  let lyrics = lyricsFor(req);
  if (mode !== "mashup" && cover && !lyrics && source) lyrics = source.instrumental ? "[Instrumental]" : source.lyrics.trim();
  const needsLyrics = !lyrics && !req.instrumental && mode !== "mashup";
  const clips = req.yue2.revisionId ? 1 : Math.min(maxClips, Math.max(1, req.clips ?? settings.clipsPerCreate));
  const weird = req.weirdness / 100;
  const influence = req.styleInfluence / 100;
  const model = resolveYue2Model(settings.modelQuality, settings.yue2.backbone);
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
    vae: settings.yue2.vae === "legacy" && yue2ModelInstalled(yue2Files.vaeLegacy) ? yue2Files.vaeLegacy : yue2Files.vae,
    cfg_scale: influence > 0.5 ? round4(1 + 0.6 * (influence - 0.5)) : null,
  };
  if (req.yue2.stream) yue2.stream = true;
  const sliders = Object.entries(req.yue2.sliders).filter(([, v]) => v > 0);
  if (sliders.length > yue2SliderLimit) throw new PlanError(`Use at most ${yue2SliderLimit} sliders at once`);
  if (sliders.length) {
    yue2.sliders = sliders.map(([id, v]) => {
      const name = yue2SliderModel(id, settings.yue2.sliderMode);
      if (!name) throw new PlanError(`The ${yue2SliderLabels[id] ?? id} slider is not installed`);
      return { name, strength: round4(v / 100) };
    });
  }
  const writer = req.yue2.writer && settings.yue2.writer && !req.yue2.revisionId && (!supplied || mode === "continue");
  if (writer && !writerReady(settings)) throw new PlanError(`The score writer is on but ${yue2WriterLabels[settings.yue2.writerProvider]} is not set up yet, turn Score Writer off or ask staff to add it under Settings, Connections`);
  if (writer) yue2.cot = "full";
  if (!writer && mode === "cover" && req.audioInfluence > 0 && settings.yue2.referenceClip) yue2.blend = round4(req.audioInfluence / 100);
  if (settings.yue2.solver !== "midpoint") yue2.solver = settings.yue2.solver;
  if (Math.abs(weird - 0.5) > 0.001) yue2.semantic_sampling = { temperature: round4(0.85 + 0.3 * weird) };
  if (req.seed >= 0) yue2.seed = req.seed;
  else if (settings.advanced.seed >= 0) yue2.seed = settings.advanced.seed;
  const [first, second] = mashup;
  const derived = mode === "mashup" && first && second ? `${first.title} x ${second.title}` : mode === "continue" && source ? `${source.title} (Continued)` : cover && source ? `${source.title} (Cover)` : "";
  const title = req.title.trim() || derived || (lyrics && lyrics !== "[Instrumental]" ? titleFrom(lyrics, style, "") : "");
  const modeExtras: PlanExtras = mode === "mashup" ? { mashup_song_ids: mashup.map((s) => s.id), score_origin: "transcribed" } : mode === "continue" ? { keep_sections: req.yue2.keepSections, score_origin: "planned" } : {};
  const sourceExtras: PlanExtras = writer ? { ...modeExtras, score_writer: true, ...(mode === "cover" || mode === "mashup" ? { score_influence: req.yue2.scoreInfluence } : {}) } : modeExtras;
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
      duration: mode === "mashup" && first ? first.duration : cover && source ? source.duration : 0,
      vocal_language: settings.vocalLanguage,
      seed: yue2.seed ?? -1,
    },
    yue2,
    needsLyrics,
    title,
    caption: style,
    lyrics,
    instrumental: req.instrumental || lyrics === "[Instrumental]",
    extras: { score_origin: supplied ? "supplied" : cover ? (req.yue2.arrange === "rearranged" ? "planned" : "transcribed") : cot === "off" ? "none" : "planned", ...(req.yue2.revisionId ? { revision_id: req.yue2.revisionId } : {}), ...(mode === "cover" && !supplied ? { cover_arrangement: req.yue2.arrange } : {}), ...(cover ? { lyric_fit: req.yue2.lyricFit } : {}), ...sourceExtras },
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
