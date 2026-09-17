import { z } from "zod";

export const Workspace = z.object({
  id: z.string(),
  name: z.string(),
  songCount: z.number().int().default(0),
  lastActivityAt: z.string().nullable().default(null),
  coverSeed: z.string().nullable().default(null),
  createdAt: z.string(),
  archived: z.boolean().default(false),
});
export type Workspace = z.infer<typeof Workspace>;

export const Playlist = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(""),
  songCount: z.number().int().default(0),
  coverSeeds: z.array(z.string()).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Playlist = z.infer<typeof Playlist>;

export const Voice = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(""),
  sourceSongId: z.string().nullable(),
  sourceTitle: z.string().default(""),
  artSeed: z.string(),
  songCount: z.number().int().default(0),
  favorite: z.boolean().default(false),
  createdAt: z.string(),
});
export type Voice = z.infer<typeof Voice>;

export const voiceRefSeconds = 30;
export const voiceRefMaxSeconds = 60;
export const voiceRefMaxParts = 3;
export const voiceRefMinPart = 1;

export const VoiceRange = z.object({ start: z.number().min(0), end: z.number().min(0) });
export type VoiceRange = z.infer<typeof VoiceRange>;

export const VoiceCreate = z.object({
  songId: z.string().min(1),
  name: z.string().min(1).max(120),
  description: z.string().max(1000).default(""),
  ranges: z.array(VoiceRange).max(voiceRefMaxParts).default([]),
});
export type VoiceCreate = z.infer<typeof VoiceCreate>;
export type VoiceCreateInput = z.input<typeof VoiceCreate>;

export const VoicePatch = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(1000).optional(),
  favorite: z.boolean().optional(),
});
export type VoicePatch = z.infer<typeof VoicePatch>;

export const SavedLyrics = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SavedLyrics = z.infer<typeof SavedLyrics>;

export const SavedStyle = z.object({
  id: z.string(),
  name: z.string(),
  body: z.string(),
  createdAt: z.string(),
});
export type SavedStyle = z.infer<typeof SavedStyle>;

export const SavedStylePatch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  body: z.string().trim().min(1).max(1000).optional(),
});
export type SavedStylePatch = z.infer<typeof SavedStylePatch>;

export const Upload = z.object({
  id: z.string(),
  name: z.string(),
  duration: z.number(),
  hasLatent: z.boolean(),
  createdAt: z.string(),
});
export type Upload = z.infer<typeof Upload>;

export const NameBody = z.object({ name: z.string().min(1).max(120) });
export const TitleBodyText = z.object({ title: z.string().min(1).max(120), body: z.string().max(5000) });
export const NameBodyText = z.object({ name: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(1000) });
export const IdList = z.object({ ids: z.array(z.string()).min(1) });
