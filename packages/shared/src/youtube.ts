import { z } from "zod";

export const youtubeHosts = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];

export function isYoutubeUrl(raw: string) {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return youtubeHosts.includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export const YoutubeUrl = z.object({
  url: z.string().min(4).max(500),
});

export const YoutubeImportRequest = z.object({
  url: z.string().min(4).max(500),
  title: z.string().max(120).default(""),
  workspaceId: z.string().default("default"),
  skipAnalysis: z.boolean().default(false),
  normalize: z.boolean().default(false),
});
export type YoutubeImportRequest = z.infer<typeof YoutubeImportRequest>;

export const YoutubeInfo = z.object({
  id: z.string().default(""),
  title: z.string().default(""),
  uploader: z.string().default(""),
  duration: z.number().default(0),
  thumbnail: z.string().default(""),
});
export type YoutubeInfo = z.infer<typeof YoutubeInfo>;

export const YoutubeStatus = z.object({
  ready: z.boolean(),
  version: z.string().default(""),
  binary: z.string().default(""),
});
export type YoutubeStatus = z.infer<typeof YoutubeStatus>;
