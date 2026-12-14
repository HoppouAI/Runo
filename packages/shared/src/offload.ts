import { z } from "zod";

export const offloadTasks = ["generate", "decode", "encode", "analyze", "lyrics", "stems"] as const;
export const OffloadTask = z.enum(offloadTasks);
export type OffloadTask = z.infer<typeof OffloadTask>;

export const OffloadTasks = z.object({
  generate: z.boolean().default(false),
  decode: z.boolean().default(true),
  encode: z.boolean().default(true),
  analyze: z.boolean().default(true),
  lyrics: z.boolean().default(true),
  stems: z.boolean().default(true),
});
export type OffloadTasks = z.infer<typeof OffloadTasks>;

export const offloadTaskInfo: Record<OffloadTask, { label: string; body: string; needs: string }> = {
  generate: { label: "Song generation", body: "Making the songs themselves, so the offload server is the main generation server and this computer keeps the site, the library and the queue. Covers the ACE-Step models and ACE Music Flash, YuE2 songs are still made here. A song whose models are not on the offload server is made here too.", needs: "the sound model and composer you use, or ACE Music Flash" },
  decode: { label: "Song decoding", body: "Turning finished songs into audio, so this computer starts on the next song right away. Replace Section, Extend, Add Intro, Join and Add a Part still decode here.", needs: "the same decoder you picked here" },
  encode: { label: "Encoding and WAV downloads", body: "Turning uploads, imports and stems into latents, and building WAV downloads.", needs: "the same decoder you picked here" },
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
  flash: boolean;
};

export const OffloadEngines = z.object({
  flash: z.boolean().default(false),
  flashLm: z.array(z.string()).default([]),
});
export type OffloadEngines = z.infer<typeof OffloadEngines>;

export const offloadFlashHeader = "x-runo-flash";

export type OffloadServing = {
  enabled: boolean;
  port: number;
  addresses: string[];
};

export const offloadServePort = 8788;
