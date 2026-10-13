import { z } from "zod";

export const offloadTasks = ["encode", "analyze", "lyrics", "stems"] as const;
export const OffloadTask = z.enum(offloadTasks);
export type OffloadTask = z.infer<typeof OffloadTask>;

export const OffloadTasks = z.object({
  encode: z.boolean().default(true),
  analyze: z.boolean().default(true),
  lyrics: z.boolean().default(true),
  stems: z.boolean().default(true),
});
export type OffloadTasks = z.infer<typeof OffloadTasks>;

export const offloadTaskInfo: Record<OffloadTask, { label: string; body: string; needs: string }> = {
  encode: { label: "Encoding and decoding", body: "Turning uploads, imports and stems into latents, and building WAV downloads.", needs: "the same decoder you picked here" },
  analyze: { label: "Song analysis", body: "Listening to uploads for the lyrics, tempo, key and a description.", needs: "a composer and a sound model" },
  lyrics: { label: "Lyric sync", body: "Timing the lyrics against the audio for the karaoke view.", needs: "the sound model the song was made with" },
  stems: { label: "Stem separation", body: "Splitting songs with the separation models. These run in their own lane so songs keep generating meanwhile.", needs: "the separation models" },
};

export const OffloadState = z.enum(["off", "connecting", "online", "offline"]);
export type OffloadState = z.infer<typeof OffloadState>;

export type OffloadStatus = {
  state: OffloadState;
  message: string;
  ready: Record<OffloadTask, boolean>;
  vae: string[];
  dit: number;
  lm: number;
  sep: number;
};

export type OffloadServing = {
  enabled: boolean;
  port: number;
  addresses: string[];
};

export const offloadServePort = 8788;
