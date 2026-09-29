import { z } from "zod";
import { LyricSync } from "./lyric-sync";

export const ShareOptions = z.object({
  allowDownload: z.boolean(),
  allowRemix: z.boolean(),
  showPrompt: z.boolean(),
  showOrigin: z.boolean(),
});
export type ShareOptions = z.infer<typeof ShareOptions>;

export const defaultShareOptions: ShareOptions = { allowDownload: true, allowRemix: true, showPrompt: true, showOrigin: false };

export const SharePatch = ShareOptions.partial();
export type SharePatch = z.infer<typeof SharePatch>;

export const SongShare = ShareOptions.extend({
  token: z.string(),
  songId: z.string(),
  createdAt: z.string(),
});
export type SongShare = z.infer<typeof SongShare>;

export const SharedSong = z.object({
  token: z.string(),
  title: z.string(),
  caption: z.string(),
  lyrics: z.string(),
  instrumental: z.boolean(),
  kind: z.string(),
  modelTier: z.string().nullable(),
  duration: z.number(),
  bpm: z.number(),
  keyscale: z.string(),
  timesignature: z.string(),
  vocalLanguage: z.string(),
  playCount: z.number(),
  artSeed: z.string(),
  createdAt: z.string(),
  owner: z.object({ displayName: z.string(), avatarUrl: z.string() }),
  origin: z.object({ label: z.string(), title: z.string(), token: z.string().nullable(), artSeed: z.string() }).nullable(),
  allowDownload: z.boolean(),
  allowRemix: z.boolean(),
  showPrompt: z.boolean(),
  sync: LyricSync.nullable().default(null),
});
export type SharedSong = z.infer<typeof SharedSong>;
