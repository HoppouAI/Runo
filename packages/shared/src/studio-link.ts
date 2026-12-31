import { z } from "zod";
import type { StudioSongAsset } from "./studio";

export const maxLinkMinutes = 60;
export const maxLinks = 10;

export function webLink(raw: string) {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return "";
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d/.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && /[.:]/.test(url.hostname) ? url.href : "";
  } catch {
    return "";
  }
}

export const StudioLinkRequest = z.object({ url: z.string().min(4).max(2000) });
export type StudioLinkState = { id: string; stage: "waiting" | "running" | "done" | "failed"; progress: number; doing: string; title: string; error: string; asset: StudioSongAsset | null };
