import { z } from "zod";
import { ModelTier } from "./engine";
import { TaskType } from "./ace";
import { songCodes } from "./create";
import { isSeparatorName } from "./stems";

export const songKinds = [
  "song",
  "cover",
  "remaster",
  "extend",
  "replace",
  "edit",
  "stem",
  "layer",
  "upload",
  "sample",
  "voice",
] as const;
export const SongKind = z.enum(songKinds);
export type SongKind = z.infer<typeof SongKind>;

export function canReencode(song: { kind: SongKind; modelName: string; modelTier?: string | null }) {
  return song.kind === "upload" || song.kind === "edit" || (song.kind === "stem" && isSeparatorName(song.modelName)) || song.modelTier === "flash" || song.modelTier === "yue2";
}

type LatentFacts = { status: string; hasLatent: boolean; modelTier?: string | null; kind?: string };

export function latentEncodable(song: LatentFacts) {
  return song.status === "done" && !song.hasLatent && (song.modelTier === "flash" || song.modelTier === "yue2" || song.kind === "voice");
}

export function latentReady(song: LatentFacts) {
  return song.hasLatent || latentEncodable(song);
}

export const SongStatus = z.enum(["queued", "planning", "generating", "finishing", "done", "failed", "cancelled"]);
export type SongStatus = z.infer<typeof SongStatus>;

export const Song = z.object({
  id: z.string(),
  title: z.string(),
  caption: z.string(),
  lyrics: z.string(),
  instrumental: z.boolean(),
  kind: SongKind.catch("song"),
  taskType: TaskType,
  status: SongStatus,
  error: z.string().default(""),
  parentId: z.string().nullable(),
  track: z.string().default(""),
  workspaceId: z.string(),
  voiceId: z.string().nullable(),
  modelTier: ModelTier.nullable(),
  modelName: z.string(),
  duration: z.number(),
  bpm: z.number().int(),
  keyscale: z.string(),
  timesignature: z.string(),
  vocalLanguage: z.string(),
  seed: z.number().int(),
  liked: z.boolean(),
  disliked: z.boolean(),
  playCount: z.number().int(),
  hasLatent: z.boolean(),
  artSeed: z.string(),
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
  requestJson: z.string(),
  jobId: z.string().nullable().default(null),
  hidden: z.boolean().optional(),
});
export type Song = z.infer<typeof Song>;

export function isCoverV2(song: Pick<Song, "kind" | "requestJson">) {
  return song.kind === "cover" && /"flow_edit"\s*:\s*true/.test(song.requestJson);
}

export function isCoverV3(song: Pick<Song, "taskType">) {
  return song.taskType === "remake";
}

export function mashupSongIds(song: Pick<Song, "kind" | "requestJson">) {
  if (song.kind !== "cover" || !song.requestJson.includes("mashup_song_ids")) return [];
  try {
    const ids = (JSON.parse(song.requestJson) as { mashup_song_ids?: unknown }).mashup_song_ids;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function coverLabel(song: Pick<Song, "kind" | "requestJson" | "taskType">) {
  return mashupSongIds(song).length ? "Mashup" : isCoverV3(song) ? "Cover V3" : isCoverV2(song) ? "Cover V2" : null;
}

export type SongSummary = Omit<Song, "lyrics" | "requestJson"> & { label?: string | null; hasCodes?: boolean; hasLyrics?: boolean };

const wordsIn = (lyrics: string) => {
  const text = lyrics.trim();
  return !!text && text !== "[Instrumental]";
};

export function isFullSong(song: SongSummary | Song): song is Song {
  return typeof (song as Song).requestJson === "string";
}

export function toSongSummary(song: Song): SongSummary {
  const { lyrics: _lyrics, requestJson: _request, ...rest } = song;
  return { ...rest, label: coverLabel(song), hasCodes: !!songCodes(song.requestJson), hasLyrics: wordsIn(song.lyrics) };
}

export function songHasLyrics(song: SongSummary | Song) {
  return isFullSong(song) ? wordsIn(song.lyrics) : !!song.hasLyrics;
}

export function songLabel(song: SongSummary | Song) {
  return isFullSong(song) ? coverLabel(song) : (song.label ?? null);
}

export function songHasCodes(song: SongSummary | Song) {
  return isFullSong(song) ? !!songCodes(song.requestJson) : !!song.hasCodes;
}

export const SongPatch = z
  .object({
    title: z.string().min(1).max(120),
    liked: z.boolean(),
    disliked: z.boolean(),
    workspaceId: z.string(),
    caption: z.string().max(2000),
    lyrics: z.string().max(7500),
    instrumental: z.boolean(),
    bpm: z.number().int().min(0).max(400),
    keyscale: z.string().max(32),
    timesignature: z.string().max(8),
    vocalLanguage: z.string().max(8),
  })
  .partial();
export type SongPatch = z.infer<typeof SongPatch>;

export const BulkAction = z.enum(["trash", "restore", "delete", "like", "unlike", "move"]);
export type BulkAction = z.infer<typeof BulkAction>;

export const BulkSongBody = z.object({
  ids: z.array(z.string()).min(1).max(500),
  action: BulkAction,
  workspaceId: z.string().optional(),
});
export type BulkSongBody = z.infer<typeof BulkSongBody>;

export const EmptyTrashBody = z.object({ workspaceId: z.string().optional() });
export type EmptyTrashBody = z.infer<typeof EmptyTrashBody>;

export const SongSort = z.enum(["newest", "oldest", "title", "duration", "liked"]);
export type SongSort = z.infer<typeof SongSort>;

export const SongFilter = z.enum(["all", "liked", "uploads", "covers", "extensions", "stems", "trash"]);
export type SongFilter = z.infer<typeof SongFilter>;

export const songFlags = ["liked", "disliked", "uploads", "songs", "covers", "remasters", "extensions", "stems", "voices", "instrumental", "vocals"] as const;
export const SongFlag = z.enum(songFlags);
export type SongFlag = z.infer<typeof SongFlag>;

const queryBool = z.preprocess((v) => v === true || v === "true" || v === "1", z.boolean());
const flagList = z.preprocess((v) => (typeof v === "string" ? v.split(",").filter(Boolean) : v), z.array(SongFlag));

export const SongQuery = z.object({
  workspaceId: z.string().optional(),
  playlistId: z.string().optional(),
  search: z.string().default(""),
  sort: SongSort.default("newest"),
  filter: SongFilter.default("all"),
  flags: flagList.default([]),
  hideDisliked: queryBool.default(false),
  hideStems: queryBool.default(false),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export type SongQuery = z.infer<typeof SongQuery>;

export type SongPage = { items: SongSummary[]; total: number; page: number; pageSize: number };

export const PeaksDetail = z.enum(["overview", "fine"]);
export type PeaksDetail = z.infer<typeof PeaksDetail>;
export const peakBuckets: Record<PeaksDetail, number> = { overview: 400, fine: 4000 };
export const PeaksQuery = z.object({ detail: PeaksDetail.default("overview") });

export const JobStage = z.enum(["queued", "lm", "encode", "synth", "decode", "post", "done", "failed", "cancelled"]);
export type JobStage = z.infer<typeof JobStage>;

export const Job = z.object({
  id: z.string(),
  stage: JobStage,
  songIds: z.array(z.string()),
  label: z.string(),
  error: z.string().default(""),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type Job = z.infer<typeof Job>;

export const artVersion = 2;
