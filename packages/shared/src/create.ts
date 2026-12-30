import { z } from "zod";
import { ModelTier } from "./engine";
import { StemTrack } from "./ace";
import { LoraPick } from "./loras";
import { Yue2Arrangement, Yue2Cot, Yue2LyricFit, yue2AbcMax, yue2DualDefaults, yue2KeepMax } from "./yue2";
import { CoverOptions } from "./cover";
import { FlashQuick } from "./flash";

export const CreateMode = z.enum(["simple", "advanced"]);
export type CreateMode = z.infer<typeof CreateMode>;

export const VocalGender = z.enum(["any", "male", "female"]);
export type VocalGender = z.infer<typeof VocalGender>;

export const audioModes = [
  "cover",
  "cover-v2",
  "cover-v3",
  "remix",
  "remaster",
  "extend",
  "prepend",
  "replace",
  "crop",
  "remove",
  "reverse",
  "speed",
  "fade-in",
  "fade-out",
  "stems",
  "add-stem",
  "edit-vocals",
  "edit-instruments",
  "sample",
  "rerender",
  "join",
  "mashup",
  "continue",
] as const;
export const AudioMode = z.enum(audioModes);
export type AudioMode = z.infer<typeof AudioMode>;

export const samplePlacements = ["loop", "intro"] as const;
export const SamplePlacement = z.enum(samplePlacements);
export type SamplePlacement = z.infer<typeof SamplePlacement>;
export const coverV3Orders = ["after", "before"] as const;
export const CoverV3Order = z.enum(coverV3Orders);
export type CoverV3Order = z.infer<typeof CoverV3Order>;

export const sampleLimits = { min: 1, pick: 60, song: 120 } as const;
export const sampleSongLength = (slice: number) => Math.min(600, Math.max(sampleLimits.song, Math.round(slice + 60)));

export function songCodes(requestJson: string) {
  try {
    const codes = (JSON.parse(requestJson) as { audio_codes?: unknown }).audio_codes;
    return typeof codes === "string" ? codes.trim() : "";
  } catch {
    return "";
  }
}

export const joinLimits = { bridge: 60, bridgeDefault: 8, blend: 3 } as const;

export function joinLyrics(first: string, second: string) {
  const parts = [first, second].map((l) => l.trim()).filter((l) => l && l !== "[Instrumental]");
  return parts.length ? parts.join("\n\n") : "[Instrumental]";
}

export const mashupLimits = { songs: 2, parts: 64, min: 1, total: 600, blend: 1.2, piece: 15 } as const;

export const MashupPart = z.object({
  songId: z.string(),
  start: z.number().min(0),
  end: z.number().min(0),
});
export type MashupPart = z.infer<typeof MashupPart>;

export function mashupLength(parts: { start: number; end: number }[]) {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.end - p.start), 0);
  return Math.max(0, total - mashupLimits.blend * Math.max(0, parts.length - 1));
}

export function sliceLyrics(lyrics: string, start: number, end: number, duration: number) {
  const blocks: { lines: string[]; sung: number }[] = [];
  for (const line of lyrics.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const last = blocks.at(-1);
    if (line.startsWith("[")) {
      if (!last || last.sung > 0) blocks.push({ lines: [line], sung: 0 });
      else last.lines.push(line);
      continue;
    }
    const block = last ?? { lines: [], sung: 0 };
    if (!last) blocks.push(block);
    block.lines.push(line);
    block.sung++;
  }
  const total = blocks.reduce((sum, b) => sum + b.sung, 0);
  if (!total || duration <= 0) return "";
  let done = 0;
  const spans = blocks.map((b) => {
    const from = (done / total) * duration;
    done += b.sung;
    return { ...b, from, to: (done / total) * duration };
  });
  const overlap = (b: { from: number; to: number }) => Math.min(end, b.to) - Math.max(start, b.from);
  const inside = spans.filter((b) => b.sung > 0 && (b.from + b.to) / 2 >= start && (b.from + b.to) / 2 < end);
  const best = spans.filter((b) => b.sung > 0 && overlap(b) > 0).sort((x, y) => overlap(y) - overlap(x))[0];
  const picked = inside.length ? inside : best ? [best] : [];
  return picked.map((b) => b.lines.join("\n")).join("\n");
}

export type TimedLine = { text: string; start: number };

export type SongSections = { sections: number[]; lines: TimedLine[] | null };

export type MashupSource = { songId: string; duration: number; bpm: number; lyrics: string; instrumental: boolean; sections?: number[]; timed?: TimedLine[] | null };

function barGrid(song: MashupSource, piece: number) {
  const bar = 240 / (song.bpm > 0 ? song.bpm : 120);
  const step = bar * Math.max(1, Math.round(piece / bar));
  const marks = [];
  for (let t = 0; t < song.duration - step / 2; t += step) marks.push(t);
  return [...marks, song.duration];
}

function nearest(marks: number[], at: number) {
  let best = 0;
  for (let i = 0; i < marks.length - 1; i++) if (Math.abs((marks[i] as number) - at) < Math.abs((marks[best] as number) - at)) best = i;
  return best;
}

export function mashupCuts<T extends MashupSource>(songs: T[], length = 0) {
  if (songs.length < 2) return [];
  const average = songs.reduce((sum, s) => sum + s.duration, 0) / songs.length;
  const total = Math.min(mashupLimits.total, length > 0 ? length : average);
  const piece = Math.min(mashupLimits.piece, total / 3);
  const cuts: { song: T; start: number; end: number }[] = [];
  let made = 0;
  for (let i = 0; cuts.length < mashupLimits.parts; i++) {
    const song = songs[i % songs.length] as T;
    const marks = song.sections && song.sections.length > 2 && song.duration >= mashupLimits.piece * 3 ? song.sections : barGrid(song, piece);
    const left = total - made;
    const last = i > 0 && left < piece * 1.5;
    const from = i === 0 ? 0 : nearest(marks, last ? song.duration - left : (made / total) * song.duration);
    const start = marks[from] as number;
    let to = from + 1;
    while (to < marks.length - 1 && (marks[to] as number) - start < piece) to++;
    const end = last || (i > 0 && song.duration - (marks[to] as number) < piece) ? song.duration : (marks[to] as number);
    if (end - start >= mashupLimits.min) {
      cuts.push({ song, start, end });
      made += end - start - mashupLimits.blend;
    }
    if (cuts.length >= 2 && (last || made >= total - mashupLimits.min)) break;
  }
  return cuts;
}

function timedLyrics(lines: TimedLine[], start: number, end: number) {
  const inside = lines.filter((l) => !l.text.trim().startsWith("[") && l.start >= start - 0.5 && l.start < end - 0.5);
  const first = inside[0];
  if (!first) return "";
  const tag = lines.filter((l) => l.text.trim().startsWith("[") && l.start <= first.start + 0.5).at(-1);
  return [tag?.text.trim(), ...inside.map((l) => l.text.trim())].filter(Boolean).join("\n");
}

export function mashupLyrics(parts: { lyrics: string; instrumental: boolean; duration: number; start: number; end: number; timed?: TimedLine[] | null }[]) {
  const chunks = parts.filter((p) => !p.instrumental).map((p) => (p.timed?.length ? timedLyrics(p.timed, p.start, p.end) : sliceLyrics(p.lyrics, p.start, p.end, p.duration))).filter(Boolean);
  return chunks.length ? chunks.join("\n\n") : "[Instrumental]";
}

export const coverGoals = ["restyle", "instruments", "vocals", "lyrics"] as const;
export const CoverGoal = z.enum(coverGoals);
export type CoverGoal = z.infer<typeof CoverGoal>;

export const AudioSource = z.object({
  songId: z.string().nullable().default(null),
  uploadId: z.string().nullable().default(null),
});
export type AudioSource = z.infer<typeof AudioSource>;

export const AudioCondition = z.object({
  source: AudioSource,
  mode: AudioMode,
  rangeStart: z.number().min(0).default(0),
  rangeEnd: z.number().min(0).default(0),
  extendBy: z.number().min(1).max(600).default(60),
  speed: z.number().min(0.25).max(4).default(1),
  fadeSeconds: z.number().min(0.1).max(60).default(3),
  tracks: z.array(StemTrack).default([]),
  placement: SamplePlacement.default("loop"),
  order: CoverV3Order.default("after"),
  influence: z.number().int().min(0).max(100).default(100),
  joinSongId: z.string().nullable().default(null),
  bridge: z.number().min(0).max(joinLimits.bridge).default(joinLimits.bridgeDefault),
  parts: z.array(MashupPart).max(mashupLimits.parts).default([]),
});
export type AudioCondition = z.infer<typeof AudioCondition>;

export const keyRoots = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;
export const timeSignatures = ["2", "3", "4", "6"] as const;
export const bpmLimits = { min: 40, max: 220 } as const;

export const seedMax = 4294967295;
export const maxClips = 8;
export const clipSeed = (seed: number, i: number) => (seed + i) % (seedMax + 1);

export const Yue2Quick = z.object({
  cot: Yue2Cot.nullable().default(null),
  steps: z.number().int().min(4).max(64).nullable().default(null),
  abc: z.string().max(yue2AbcMax).default(""),
  revisionId: z.string().max(64).nullable().default(null),
  stream: z.boolean().default(true),
  writer: z.boolean().default(false),
  scoreInfluence: z.number().int().min(0).max(100).default(100),
  arrange: Yue2Arrangement.default("original"),
  lyricFit: Yue2LyricFit.default("fit"),
  evenBars: z.boolean().default(true),
  keepSections: z.number().int().min(1).max(yue2KeepMax).default(2),
  musicGuidance: z.number().min(1).max(5).default(yue2DualDefaults.music),
  lyricsGuidance: z.number().min(1).max(5).default(yue2DualDefaults.lyrics),
});
export type Yue2Quick = z.infer<typeof Yue2Quick>;

export const CreateRequest = z.object({
  mode: CreateMode.default("advanced"),
  description: z.string().max(2000).default(""),
  styles: z.string().max(1000).default(""),
  lyrics: z.string().max(5000).default(""),
  instrumental: z.boolean().default(false),
  title: z.string().max(120).default(""),
  workspaceId: z.string().default("default"),
  voiceId: z.string().nullable().default(null),
  referenceSongId: z.string().nullable().default(null),
  vocalGender: VocalGender.default("any"),
  weirdness: z.number().min(0).max(100).default(50),
  styleInfluence: z.number().min(0).max(100).default(50),
  audioInfluence: z.number().min(0).max(100).default(25),
  duration: z.number().int().min(0).max(600).default(0),
  bpm: z.number().int().min(0).max(bpmLimits.max).default(0),
  keyscale: z.string().max(32).default(""),
  timesignature: z.string().max(8).default(""),
  excludeStyles: z.string().max(500).default(""),
  modelTier: ModelTier.optional(),
  customModel: z.string().max(260).optional(),
  clips: z.number().int().min(1).max(maxClips).optional(),
  seed: z.number().int().min(-1).max(seedMax).default(-1),
  maxMode: z.boolean().default(false),
  guidance: z.number().min(1).max(5).nullable().default(null),
  yue2: Yue2Quick.prefault({}),
  flash: FlashQuick.prefault({}),
  cover: CoverOptions.prefault({}),
  audio: AudioCondition.nullable().default(null),
  lora: LoraPick.nullable().default(null),
  ditLora: LoraPick.nullable().default(null),
  studioId: z.string().max(64).optional(),
});
export type CreateRequest= z.infer<typeof CreateRequest>;
export type CreateRequestInput = z.input<typeof CreateRequest>;

export const LyricsHelpRequest = z.object({
  prompt: z.string().min(1).max(1000),
  currentLyrics: z.string().max(5000).default(""),
  styles: z.string().max(1000).default(""),
});
export type LyricsHelpRequest = z.infer<typeof LyricsHelpRequest>;

export const StyleHelpRequest = z.object({
  styles: z.string().max(1000),
  lyrics: z.string().max(5000).default(""),
});
export type StyleHelpRequest = z.infer<typeof StyleHelpRequest>;

export const HelperResult = z.object({
  caption: z.string(),
  lyrics: z.string(),
  bpm: z.number().int(),
  keyscale: z.string(),
  duration: z.number(),
});
export type HelperResult = z.infer<typeof HelperResult>;
