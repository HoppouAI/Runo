import { z } from "zod";

export const serverTasks = ["generate", "decode", "encode", "analyze", "lyrics", "stems", "voice", "train"] as const;
export const ServerTask = z.enum(serverTasks);
export type ServerTask = z.infer<typeof ServerTask>;

export const ServerTasks = z.object({
  generate: z.boolean().default(true),
  decode: z.boolean().default(true),
  encode: z.boolean().default(true),
  analyze: z.boolean().default(true),
  lyrics: z.boolean().default(true),
  stems: z.boolean().default(true),
  voice: z.boolean().default(true),
  train: z.boolean().default(true),
});
export type ServerTasks = z.infer<typeof ServerTasks>;

export const serverTaskInfo: Record<ServerTask, { label: string; body: string; needs: string }> = {
  generate: { label: "Song generation", body: "Making the songs themselves. Covers the ACE-Step models and ACE Music Flash, YuE2 songs are always made on this computer. A song whose models are not on the server is made somewhere that has them.", needs: "the sound model and composer you use, or ACE Music Flash" },
  decode: { label: "Song decoding", body: "Turning finished songs into audio, so this computer starts on the next song right away. Replace Section, Extend, Add Intro, Join and Add a Part still decode here.", needs: "the same decoder you picked here" },
  encode: { label: "Encoding and WAV downloads", body: "Turning uploads, imports and stems into latents, and building WAV downloads.", needs: "the same decoder you picked here" },
  analyze: { label: "Song analysis", body: "Listening to uploads for the lyrics, tempo, key and a description.", needs: "a composer and a sound model" },
  lyrics: { label: "Lyric sync", body: "Timing the lyrics against the audio for the karaoke view.", needs: "the sound model the song was made with" },
  stems: { label: "Stem separation", body: "Splitting songs with the separation models. These run in their own lane so songs keep generating meanwhile.", needs: "the separation models" },
  voice: { label: "Voice conversion", body: "Singing vocals again in another voice. The voice is sent along with the vocals, and the server keeps a copy for a week so the next one starts right away.", needs: "the voice converter" },
  train: { label: "Voice training", body: "Training new voices and training them further. Every server trains one voice at a time and this computer can train another one meanwhile. Your recordings are sent there and deleted when the voice is done.", needs: "the voice trainer, installed in its own settings under Voice conversion" },
};

export const maxServers = 8;

export const ServerLink = z.object({
  id: z.string().min(1).max(40),
  name: z.string().max(60).default(""),
  url: z.string().max(300).default(""),
  key: z.string().max(200).default(""),
  enabled: z.boolean().default(true),
  both: z.boolean().default(true),
  tasks: ServerTasks.prefault({}),
});
export type ServerLink = z.infer<typeof ServerLink>;

export const ServerState = z.enum(["off", "connecting", "online", "offline"]);
export type ServerState = z.infer<typeof ServerState>;

export type ServerStatus = {
  id: string;
  name: string;
  state: ServerState;
  message: string;
  ready: Record<ServerTask, boolean>;
  vae: string[];
  dit: number;
  lm: number;
  sep: number;
  flash: boolean;
  making: number;
};

export const ServerEngines = z.object({
  flash: z.boolean().default(false),
  flashLm: z.array(z.string()).default([]),
  yue2Render: z.boolean().default(false),
  voice: z.boolean().default(false),
  train: z.boolean().default(false),
  further: z.boolean().default(false),
  rvc: z.boolean().default(false),
  trainRvc: z.array(z.string()).default([]),
});
export type ServerEngines = z.infer<typeof ServerEngines>;

export const serverFlashHeader = "x-runo-flash";
export const serverBothHeader = "x-runo-both";

export type ServerServing = {
  enabled: boolean;
  port: number;
  addresses: string[];
};

export const serverPort = 8788;

export function serverName(link: Pick<ServerLink, "name" | "url">) {
  const name = link.name.trim();
  if (name) return name;
  try {
    return new URL(link.url).hostname;
  } catch {
    return "the server";
  }
}
