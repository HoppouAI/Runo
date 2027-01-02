import { z } from "zod";
import type { SongPlan, SongStream } from "./events";
import type { JobStage } from "./song";
import { SeparateRequest } from "./stems";
import type { StudioPerson, StudioRights } from "./studio-library";
import { StudioLyricLine } from "./studio-lyrics";
import { maxPluginState } from "./studio-plugins";

export const studioColors = ["#a56bf0", "#4a9be6", "#2fb8c4", "#63b84a", "#e9a93b", "#e8703a", "#ec4b36"] as const;
export const StudioColor = z.string().regex(/^#[0-9a-f]{6}$/i);
export const studioPatternNames = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export const studioNoteNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

const id = z.string().min(1).max(64);
const beats = z.number().min(0).max(100_000);
const db = z.number().min(-80).max(24);

export const StudioTrackType = z.enum(["audio", "instrument", "drums", "sampler"]);
export type StudioTrackType = z.infer<typeof StudioTrackType>;

export const StudioScale = z.enum(["chromatic", "major", "minor", "majorPentatonic", "minorPentatonic", "harmonicMinor", "melodicMinor", "dorian", "phrygian", "lydian", "mixolydian", "locrian", "blues", "wholeTone", "diminished"]);
export type StudioScale = z.infer<typeof StudioScale>;

export const StudioNote = z.object({
  id,
  pitch: z.number().int().min(0).max(127),
  start: beats,
  length: z.number().min(0.01).max(100_000),
  velocity: z.number().min(0).max(1),
});
export type StudioNote = z.infer<typeof StudioNote>;

export const StudioSungNote = z.object({
  id,
  start: z.number().min(0).max(100_000),
  end: z.number().min(0).max(100_000),
  pitch: z.number().min(0).max(140),
  shift: z.number().min(-24).max(24).default(0),
  drift: z.number().min(0).max(2).default(1),
  vibrato: z.number().min(0).max(3).default(1),
  formant: z.number().min(-12).max(12).default(0),
  gain: db.default(0),
  muted: z.boolean().default(false),
  move: z.number().min(-100_000).max(100_000).default(0),
  stretch: z.number().min(0.05).max(20).default(1),
  lane: z.string().max(64).default(""),
});
export type StudioSungNote = z.infer<typeof StudioSungNote>;

export const StudioTake = z.object({ id, name: z.string().max(200).default(""), assetId: id, offset: beats.default(0), sung: z.array(StudioSungNote).max(20_000).nullable().default(null) });
export type StudioTake = z.infer<typeof StudioTake>;

export const StudioRegion = z.object({
  id,
  kind: z.enum(["audio", "midi", "pattern"]),
  name: z.string().max(200),
  start: beats,
  length: z.number().min(0.01).max(100_000),
  loop: beats.default(0),
  offset: beats.default(0),
  assetId: id.nullable().default(null),
  gain: db.default(0),
  fadeIn: beats.default(0),
  fadeOut: beats.default(0),
  rate: z.number().min(0.25).max(4).default(1),
  semitones: z.number().min(-24).max(24).default(0),
  reversed: z.boolean().default(false),
  notes: z.array(StudioNote).max(20_000).default([]),
  sung: z.array(StudioSungNote).max(20_000).nullable().default(null),
  takes: z.array(StudioTake).max(100).default([]),
  take: z.string().max(64).default(""),
  pattern: z.enum(studioPatternNames).default("A"),
  ownTempo: z.object({ bpm: z.number().min(20).max(400), beats: z.number().int().min(0).max(16) }).optional(),
});
export type StudioRegion = z.infer<typeof StudioRegion>;

export const StudioEffect = z.object({
  id,
  type: z.string().max(40),
  on: z.boolean().default(true),
  collapsed: z.boolean().default(false),
  params: z.record(z.string().max(40), z.number()).default({}),
  name: z.string().max(80).optional(),
  state: z.string().max(maxPluginState).optional(),
});
export type StudioEffect = z.infer<typeof StudioEffect>;

export const StudioPattern = z.object({
  bars: z.number().int().min(1).max(4).default(1),
  steps: z.record(z.string().max(8), z.array(z.number().min(0).max(1)).max(128)).default({}),
});
export type StudioPattern = z.infer<typeof StudioPattern>;

export const StudioPad = z.object({
  assetId: id.nullable().default(null),
  name: z.string().max(200).default(""),
  start: z.number().min(0).max(1).default(0),
  end: z.number().min(0).max(1).default(1),
  gain: db.default(0),
  semitones: z.number().min(-24).max(24).default(0),
  oneShot: z.boolean().default(true),
});
export type StudioPad = z.infer<typeof StudioPad>;

export const StudioTune = z.object({
  on: z.boolean().default(false),
  style: z.string().max(40).default("classic"),
  amount: z.number().min(0).max(1).default(0.7),
  useProjectKey: z.boolean().default(true),
  key: z.number().int().min(0).max(11).default(0),
  scale: StudioScale.default("major"),
  custom: z.array(z.boolean()).length(12).nullable().default(null),
  algorithm: z.enum(["clean", "natural", "live"]).default("clean"),
  harmony: z.number().min(0).max(1).default(1),
  bypass: z.array(z.boolean()).length(12).nullable().default(null),
  follow: z.string().max(64).default(""),
  range: z.enum(["any", "soprano", "alto", "low", "instrument", "bass"]).default("any"),
  picky: z.number().min(0).max(1).default(0.5),
  steady: z.boolean().default(false),
  humanize: z.number().min(0).max(1).default(0),
  flex: z.number().min(0).max(1).default(0),
  natural: z.number().min(-1).max(1).default(0),
  throat: z.number().min(-12).max(12).default(0),
  transpose: z.number().min(-24).max(24).default(0),
  detune: z.number().min(-100).max(100).default(0),
  wave: z.enum(["none", "sine", "triangle", "saw", "square"]).default("none"),
  rate: z.number().min(0.1).max(12).default(5.5),
  depth: z.number().min(0).max(200).default(30),
  onset: z.number().min(0).max(2).default(0.4),
  rise: z.number().min(0).max(2).default(0.4),
  vary: z.number().min(0).max(1).default(0.2),
  swell: z.number().min(0).max(1).default(0),
  open: z.number().min(0).max(1).default(0),
});
export type StudioTune = z.infer<typeof StudioTune>;

export const StudioPoint = z.object({ id, beat: beats, value: z.number(), hold: z.boolean().optional() });
export type StudioPoint = z.infer<typeof StudioPoint>;

export const StudioTrack = z.object({
  id,
  type: StudioTrackType,
  name: z.string().max(200),
  color: StudioColor,
  volume: db.default(0),
  pan: z.number().min(-1).max(1).default(0),
  mute: z.boolean().default(false),
  solo: z.boolean().default(false),
  collapsed: z.boolean().default(false),
  reverb: z.number().min(0).max(1).default(0),
  effects: z.array(StudioEffect).max(24).default([]),
  effectsOn: z.boolean().default(true),
  blend: z.number().min(0).max(1).default(1),
  presetName: z.string().max(80).default(""),
  groupId: z.string().max(64).default(""),
  tune: StudioTune.prefault({}),
  instrument: z.string().max(60).default("grand"),
  swing: z.number().min(0).max(1).default(0),
  patterns: z.partialRecord(z.enum(studioPatternNames), StudioPattern).default({}),
  samplerMode: z.enum(["pads", "keys"]).default("pads"),
  pads: z.array(StudioPad).max(16).default([]),
  regions: z.array(StudioRegion).max(5000).default([]),
  automation: z.record(z.string().max(80), z.array(StudioPoint).max(5000)).default({}),
});
export type StudioTrack = z.infer<typeof StudioTrack>;

export const maxFolderDepth = 4;
export const StudioGroup = z.object({
  id,
  name: z.string().max(200),
  icon: z.string().max(20).default(""),
  color: z.string().regex(/^(#[0-9a-f]{6})?$/i).default(""),
  parentId: z.string().max(64).default(""),
  before: z.string().max(64).default(""),
  volume: db.default(0),
  mute: z.boolean().default(false),
  solo: z.boolean().default(false),
  collapsed: z.boolean().default(false),
});
export type StudioGroup = z.infer<typeof StudioGroup>;

export const StudioMaster = z.object({
  volume: db.default(0),
  preset: z.string().max(40).default(""),
  intensity: z.number().min(0).max(1).default(0.5),
  eqOn: z.boolean().default(false),
  low: z.number().min(-12).max(12).default(0),
  mid: z.number().min(-12).max(12).default(0),
  high: z.number().min(-12).max(12).default(0),
});
export type StudioMaster = z.infer<typeof StudioMaster>;

export const StudioNewSong = z.object({ job: id, name: z.string().max(200), number: z.number().int().min(0).max(100).default(0), seconds: z.number().min(0).max(100_000), tempo: z.number().min(0).max(400).default(0) });
export type StudioNewSong = z.infer<typeof StudioNewSong>;

export const StudioSplit = z.object({ jobId: id, kind: z.enum(["split", "voice", "dry", "song"]).default("split"), muteTrack: z.string().max(64).default(""), muted: z.boolean().default(false), assets: z.array(id).max(40), song: StudioNewSong.nullable().default(null) });
export type StudioSplit = z.infer<typeof StudioSplit>;

export const StudioSplitRequest = SeparateRequest.extend({ projectId: id, name: z.string().trim().max(160).default(""), seconds: z.number().min(0).max(100_000).default(0) });
export type StudioSplitRequest = z.input<typeof StudioSplitRequest>;

export type StudioSplitStart = { jobId: string; stems: { assetId: string; label: string }[] };
export type StudioSplitState = { stage: JobStage; error: string; ready: string[]; stream?: SongStream | null; made?: SongPlan & { title: string } };

export const maxStudioNotes = 50_000;

export const StudioDoc = z.object({
  version: z.literal(1).default(1),
  bpm: z.number().min(20).max(400).default(120),
  beatsPerBar: z.number().int().min(1).max(16).default(4),
  key: z.number().int().min(0).max(11).nullable().default(null),
  scale: StudioScale.default("major"),
  tracks: z.array(StudioTrack).max(100).default([]),
  groups: z.array(StudioGroup).max(100).default([]),
  master: StudioMaster.prefault({}),
  cycle: z.object({ on: z.boolean(), start: beats, end: beats }).default({ on: false, start: 0, end: 4 }),
  notes: z.string().max(maxStudioNotes).default(""),
  lyricTimes: z.array(StudioLyricLine).max(2000).default([]),
  splits: z.array(StudioSplit).max(50).default([]),
});
export type StudioDoc = z.infer<typeof StudioDoc>;

export const StudioProjectSave = z.object({ title: z.string().trim().min(1).max(120).optional(), doc: StudioDoc.optional(), base: z.number().int().optional() });
export type StudioProjectSave = z.infer<typeof StudioProjectSave>;

export const StudioExportPart = z.object({
  name: z.string().trim().min(1).max(300),
  trackIds: z.array(z.string().max(64)).max(100).nullable().default(null),
  master: z.boolean().default(false),
  from: beats,
  to: beats,
  tail: z.number().min(0).max(30).default(2),
  trim: z.boolean().default(false),
});
export type StudioExportPart = z.infer<typeof StudioExportPart>;

export const StudioExportFormat = z.enum(["wav", "mp3", "m4a"]);
export type StudioExportFormat = z.infer<typeof StudioExportFormat>;

export const StudioExportRequest = z.object({ doc: StudioDoc, parts: z.array(StudioExportPart).min(1).max(100), projectId: z.string().max(64).optional(), format: StudioExportFormat.default("wav") });
export type StudioExportRequest = z.infer<typeof StudioExportRequest>;
export const StudioConvertRequest = z.object({ chunkId: z.string().min(1).max(64), format: StudioExportFormat });
export type StudioExportState = { id: string; stage: "waiting" | "running" | "done" | "failed"; progress: number; error: string };

export type StudioProjectSummary = {
  id: string;
  title: string;
  bpm: number;
  tracks: number;
  rev: number;
  createdAt: string;
  updatedAt: string;
  folderId: string;
  rights: StudioRights;
  owner: StudioPerson | null;
  people: StudioPerson[];
  deletedAt: string | null;
};
export type StudioAsset = { id: string; name: string; bytes: number; createdAt: string };
export type StudioSongAsset = StudioAsset & { seconds: number };
export type StudioProject = StudioProjectSummary & { doc: StudioDoc; assets: StudioAsset[] };

export type StudioFontSound = { bank: number; program: number; name: string };
export type StudioSoundFont = StudioAsset & { sounds: StudioFontSound[] };

export const fontInstrument = (id: string, { bank, program }: { bank: number; program: number }) => `sf:${id}:${bank}:${program}`;

export function fontSound(instrument: string) {
  const m = /^sf:([^:]+):(\d+):(\d+)$/.exec(instrument);
  return m ? { id: m[1] as string, bank: Number(m[2]), program: Number(m[3]) } : null;
}

export const museFont = "musescore";
export const museSound = (program: number, bank = 0) => fontInstrument(museFont, { bank, program });
export const fontKey = ({ id, bank, program }: { id: string; bank: number; program: number }) => (id === museFont ? `${museFont}-${bank}-${program}` : id);

const fontSoundsIn = (doc: StudioDoc) => doc.tracks.flatMap((t) => (t.type === "instrument" ? (fontSound(t.instrument) ?? []) : []));
export const studioFontIds = (doc: StudioDoc) => [...new Set(fontSoundsIn(doc).flatMap((s) => (s.id === museFont ? [] : s.id)))];
export const studioMuseSounds = (doc: StudioDoc) => fontSoundsIn(doc).filter((s) => s.id === museFont);
export const studioAssetIds = (doc: StudioDoc) => [...studioSoundIds(doc), ...studioFontIds(doc)];

export function studioSoundIds(doc: StudioDoc, spareTakes = true) {
  const ids = new Set<string>();
  for (const track of doc.tracks) {
    for (const region of track.regions) {
      if (region.assetId) ids.add(region.assetId);
      if (spareTakes) for (const take of region.takes) ids.add(take.assetId);
    }
    for (const pad of track.pads) if (pad.assetId) ids.add(pad.assetId);
  }
  return [...ids];
}
