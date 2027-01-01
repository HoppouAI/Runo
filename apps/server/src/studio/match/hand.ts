import { parentPort } from "node:worker_threads";
import { effectsOf, plain } from "./chain";
import { listenTo } from "./ears";
import { measure, rate, type Sound, type Stereo } from "./measure";
import { lend, lowPass, quick } from "./quick";
import type { Vectors } from "./search";
import { sungIn, type Sung } from "./tuning";

export type HandSetup = { source: Stereo; bands: number; engine: string; models: string; clip: number };
export type Effects = { type: string; params: Record<string, number> }[];
export type HandJob = { id: number; effects: Effects } | { id: number; voice: Stereo };
export type Tried = { sound: Sound; vectors: Vectors | null };
export type HandDone = Tried | { sung: Sung | null };
export type HandNews = { free: true } | { id: number; done: HandDone } | { id: number; error: string };

let setup: HandSetup | null = null;
const say = (news: HandNews) => parentPort?.postMessage(news);

async function attempt(effects: Effects): Promise<Tried> {
  if (!setup) throw new Error("There is no audio to try effects on");
  const { source, bands, engine, models, clip } = setup;
  const audio = quick(source, effects);
  const heard = engine ? listenTo(engine, models, [clip ? lowPass(audio, clip, lend("heard", audio[0].length)) : audio], true) : null;
  return { sound: measure(audio, bands), vectors: (await heard)?.[0] ?? null };
}

function warmUp() {
  const sound = [0, 1].map((c) => Float32Array.from({ length: rate }, (_, i) => Math.sin(i * (0.05 + c * 0.01)) * Math.sin(i / 3000) * 0.4)) as Stereo;
  const effects = effectsOf(plain(), { loud: -20, bpm: 120 }, true);
  for (let i = 0; i < 12; i++) measure(quick(sound, effects));
}

parentPort?.on("message", (job: HandSetup | HandJob) => {
  if ("source" in job) {
    setup = job;
    return;
  }
  const { id } = job;
  const trying = "effects" in job;
  const work: Promise<HandDone> = trying ? attempt(job.effects) : sungIn(job.voice).then((sung) => ({ sung }));
  work
    .then((done) => say({ id, done }))
    .catch((err: unknown) => say({ id, error: err instanceof Error ? err.message : "The effects could not be tried" }))
    .finally(() => !trying && say({ free: true }));
  if (trying) say({ free: true });
});

warmUp();
say({ free: true });
