import type { AceRequestInput, CreateRequest, FlashKeep, FlashRequestInput, LoraFamily, ModelEngine, ModelTier, SongKind, StemTrack, TaskType, Yue2Arrangement, Yue2LyricFit, Yue2RequestInput, Yue2ScoreOrigin } from "@runo/shared";

export type LoraRef = { id: string; family: LoraFamily; trigger?: string };

export type SourceTransform = { pitch: number; tempo: number };

export type SampleCut = { start: number; end: number; length: number; loop: boolean };

export type JoinCut = { first: string; second: string; bridge: number };

export type PlanExtras = { pitch_shift?: number; tempo_scale?: number; reference_song_id?: string; max_mode?: boolean; mashup_song_ids?: string[]; keep_sections?: number; score_writer?: boolean; score_influence?: number; writer_model?: string; writer_notes?: string; score_origin?: Yue2ScoreOrigin; revision_id?: string; cover_arrangement?: Yue2Arrangement; lyric_fit?: Yue2LyricFit; even_bars?: boolean; score_rewrite?: boolean; melody_only?: boolean; reference_cover?: boolean; remix?: boolean; remix_lyrics?: boolean; remix_no_score?: boolean; remix_singer?: boolean; original_bpm?: boolean };

export type Plan = {
  tier: ModelTier;
  engine: ModelEngine;
  kind: SongKind;
  taskType: TaskType;
  needsLm: boolean;
  clips: number;
  base: AceRequestInput;
  yue2: Yue2RequestInput | null;
  flash?: FlashRequestInput | null;
  flashKeep?: FlashKeep;
  needsLyrics: boolean;
  title: string;
  caption: string;
  lyrics: string;
  instrumental: boolean;
  tracks?: StemTrack[];
  transform?: SourceTransform;
  sample?: SampleCut;
  join?: JoinCut;
  vocalsOnly?: boolean;
  extras?: PlanExtras;
  meta?: SongMeta;
  lengthPick?: { min: number; max: number };
  remix?: boolean;
};

export type SongMeta = { bpm: number; keyscale: string; timesignature: string };

export class PlanError extends Error {}

const genderTag: Record<CreateRequest["vocalGender"], string> = {
  any: "",
  male: "male vocals",
  female: "female vocals",
};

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

export function round4(n: number) {
  return Math.round(n * 10000) / 10000;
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
