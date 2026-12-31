import { parentPort, workerData } from "node:worker_threads";
import { listenTo } from "./ears";
import { measure, type Sound, type Stereo } from "./measure";
import { lowPass } from "./pieces";
import { quick } from "./quick";
import type { Vectors } from "./search";

export type HandSetup = { source: Stereo; bands: number; engine: string; models: string; clip: number };
export type HandJob = { type: string; params: Record<string, number> }[];
export type HandNews = { sound: Sound; vectors: Vectors | null } | { error: string };

const { source, bands, engine, models, clip } = workerData as HandSetup;

async function attempt(effects: HandJob): Promise<HandNews> {
  const audio = quick(source, effects);
  const heard = engine ? listenTo(engine, models, [clip ? lowPass(audio, clip) : audio], true) : null;
  return { sound: measure(audio, bands), vectors: (await heard)?.[0] ?? null };
}

parentPort?.on("message", (effects: HandJob) => {
  attempt(effects)
    .catch((err: unknown) => ({ error: err instanceof Error ? err.message : "The effects could not be tried" }))
    .then((news) => parentPort?.postMessage(news));
});
