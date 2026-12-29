import { readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { availableParallelism, constants, freemem, setPriority } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { StepJob, StudioDoc, StudioExportPart } from "@runo/shared";
import { toFloatWav } from "../audio/ffmpeg";
import { config } from "../config";
import { parseFloatWav } from "./float-wav";
import { stepPool } from "./step-pool";

export type RenderJob = { doc: StudioDoc; parts: StudioExportPart[]; assets: Record<string, string>; files: string[] };
export type RenderNews = { ready: true } | { progress: number } | { done: true } | { error: string };

type Sound = { numberOfChannels: number; length: number; sampleRate: number; getChannelData: (channel: number) => Float32Array; copyToChannel: (data: Float32Array, channel: number) => void };
type Context = { suspend: (time: number) => Promise<void>; startRendering: () => Promise<Sound> };
type AudioLibrary = {
  AudioBuffer: new (options: { numberOfChannels: number; length: number; sampleRate: number }) => Sound;
  OfflineAudioContext: { prototype: Context };
};
type Engine = {
  setUp: (options: {
    worklet: (name: string) => string;
    readAsset: (id: string) => Promise<Sound>;
    readFont: (id: string) => Promise<ArrayBuffer>;
    room: () => { lanes: number; bytes: number };
    runSteps: (steps: StepJob["steps"], audio: Sound) => Promise<Sound>;
  }) => void;
  renderParts: (doc: StudioDoc, parts: StudioExportPart[], save: (index: number, wav: Uint8Array) => Promise<void>, options: { onProgress: (ratio: number) => void }) => Promise<void>;
};

const libraryName: string = "node-web-audio-api";
const engineDir = resolve(config.root, "apps/web/src/features/studio/engine");
const lanes = Math.max(1, Math.min(8, availableParallelism() - 1));
const say = (news: RenderNews) => void process.send?.(news);

function waitForSuspends({ prototype }: AudioLibrary["OfflineAudioContext"]) {
  const { suspend, startRendering } = prototype;
  const refused = new WeakSet<Context>();
  prototype.suspend = function (time) {
    return suspend.call(this, time).catch(() => {
      refused.add(this);
      return new Promise<void>(() => undefined);
    });
  };
  prototype.startRendering = async function () {
    await new Promise((r) => setTimeout(r, 20));
    const audio = await startRendering.call(this);
    if (refused.has(this)) throw new Error("The render missed a step");
    return audio;
  };
}

async function load() {
  const library = (await import(libraryName)) as AudioLibrary;
  Object.assign(globalThis, library);
  waitForSuspends(library.OfflineAudioContext);
  const engine = (await import(pathToFileURL(resolve(engineDir, "render-server.ts")).href)) as Engine;
  return { library, engine };
}

function soundOf({ AudioBuffer }: AudioLibrary, channels: Float32Array[], sampleRate: number) {
  const sound = new AudioBuffer({ numberOfChannels: channels.length, length: Math.max(1, channels[0]?.length ?? 1), sampleRate });
  channels.forEach((c, i) => sound.copyToChannel(c, i));
  return sound;
}

async function render({ doc, parts, assets, files }: RenderJob, { library, engine }: Awaited<ReturnType<typeof load>>) {
  const pool = stepPool({ files: ["worklets.js", "worklets-rack.js", "tune-parts.js", "tune-chaser.js", "tune-worklet.js", "voice-worklet.js"].map((name) => resolve(engineDir, name)), sampleRate: 48000 }, lanes);
  engine.setUp({
    worklet: (name) => URL.createObjectURL(new Blob([readFileSync(resolve(engineDir, name))])),
    room: () => ({ lanes, bytes: freemem() * 0.5 }),
    readAsset: async (id) => {
      const path = assets[id];
      if (!path) throw new Error("That audio file is missing");
      const { channels, sampleRate } = parseFloatWav(await toFloatWav(path));
      return soundOf(library, channels, sampleRate);
    },
    readFont: async (id) => {
      const path = assets[id];
      if (!path) throw new Error("That SoundFont is missing");
      const { buffer, byteOffset, byteLength } = await readFile(path);
      return (byteOffset === 0 && byteLength === buffer.byteLength ? buffer : buffer.slice(byteOffset, byteOffset + byteLength)) as ArrayBuffer;
    },
    runSteps: async (steps, audio) => {
      const { left, right } = await pool({ steps, left: audio.getChannelData(0).slice(), right: audio.getChannelData(audio.numberOfChannels > 1 ? 1 : 0).slice() });
      return soundOf(library, [left, right], audio.sampleRate);
    },
  });
  let told = 0;
  await engine.renderParts(doc, parts, (index, wav) => writeFile(files[index] as string, wav), {
    onProgress: (progress) => {
      if (progress - told < 0.01) return;
      told = progress;
      say({ progress });
    },
  });
}

setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
process.on("disconnect", () => process.exit(0));
const loading = load();
process.once("message", (job: RenderJob) => {
  loading
    .then((loaded) => render(job, loaded))
    .then(() => say({ done: true }))
    .catch((err: unknown) => say({ error: err instanceof Error ? err.message : "The export did not work" }));
});
loading.then(
  () => say({ ready: true }),
  () => process.exit(3),
);
