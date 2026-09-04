import { z } from "zod";
import { ModelTier } from "./engine";
import { TaskType } from "./ace";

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
] as const;
export const SongKind = z.enum(songKinds);
export type SongKind = z.infer<typeof SongKind>;

export const SongStatus = z.enum(["queued", "planning", "generating", "finishing", "done", "failed", "cancelled"]);
export type SongStatus = z.infer<typeof SongStatus>;

export const Song = z.object({
  id: z.string(),
  title: z.string(),
  caption: z.string(),
  lyrics: z.string(),
  instrumental: z.boolean(),
  kind: SongKind,
  taskType: TaskType,
  status: SongStatus,
  error: z.string().default(""),
  parentId: z.string().nullable(),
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
});
export type Song = z.infer<typeof Song>;

export const SongPatch = z
  .object({
    title: z.string().min(1).max(120),
    liked: z.boolean(),
    disliked: z.boolean(),
    workspaceId: z.string(),
    caption: z.string(),
    lyrics: z.string(),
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

export const SongSort = z.enum(["newest", "oldest", "title", "duration", "liked"]);
export type SongSort = z.infer<typeof SongSort>;

export const SongFilter = z.enum(["all", "liked", "uploads", "covers", "extensions", "stems", "trash"]);
export type SongFilter = z.infer<typeof SongFilter>;

export const SongQuery = z.object({
  workspaceId: z.string().optional(),
  playlistId: z.string().optional(),
  search: z.string().default(""),
  sort: SongSort.default("newest"),
  filter: SongFilter.default("all"),
  hideDisliked: z.coerce.boolean().default(false),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export type SongQuery = z.infer<typeof SongQuery>;

export const SongPage = z.object({
  items: z.array(Song),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type SongPage = z.infer<typeof SongPage>;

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
