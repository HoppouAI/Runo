import { constants, setPriority } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { StudioHeard, StudioHeardVoice, StudioMixPart } from "@runo/shared";
import { toFloatWav } from "../audio/ffmpeg";
import { config } from "../config";
import { parseFloatWav } from "./float-wav";

export type ListenJob = { path: string } & ({ want: "sound"; from?: number; to?: number } | { want: "voice" } | { want: "mix"; barSeconds: number });
export type ListenNews = { result: unknown } | { error: string };

type Listener = {
  hearSound: (channels: Float32Array[], sampleRate: number, from?: number, to?: number) => StudioHeard;
  hearVoice: (channels: Float32Array[], sampleRate: number) => StudioHeardVoice;
  measureMix: (channels: Float32Array[], sampleRate: number, barSeconds: number) => Omit<StudioMixPart, "name" | "lufs" | "peakDb">;
};

async function listen(job: ListenJob) {
  const ears = (await import(pathToFileURL(resolve(config.root, "apps/web/src/features/studio/engine/listen.ts")).href)) as Listener;
  const { channels, sampleRate } = parseFloatWav(await toFloatWav(job.path));
  if (job.want === "voice") return ears.hearVoice(channels, sampleRate);
  if (job.want === "mix") return ears.measureMix(channels, sampleRate, job.barSeconds);
  return ears.hearSound(channels, sampleRate, job.from, job.to);
}

setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
process.on("disconnect", () => process.exit(0));
process.once("message", (job: ListenJob) => {
  listen(job)
    .then((result) => process.send?.({ result } satisfies ListenNews))
    .catch((err: unknown) => process.send?.({ error: err instanceof Error ? err.message : "That audio could not be read" } satisfies ListenNews));
});
