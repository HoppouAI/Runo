import { create } from "zustand";
import { fontSound, type StudioSoundFont } from "@runo/shared";
import { readSoundFont, type FontSample, type SoundFont } from "./sf2";

export type LoadedFont = { font: SoundFont; sounds: Map<string, AudioBuffer> };

export const useFonts = create<{ list: StudioSoundFont[]; failed: Record<string, string> }>(() => ({ list: [], failed: {} }));

const ready = new Map<string, LoadedFont>();
const loading = new Map<string, Promise<LoadedFont>>();

let readFont = async (id: string) => {
  const res = await fetch(`/api/studio/assets/${id}/audio`);
  if (!res.ok) throw new Error("That SoundFont is missing");
  return res.arrayBuffer();
};
export const setFontReader = (reader: (id: string) => Promise<ArrayBuffer>) => {
  readFont = reader;
};

export function loadFont(id: string) {
  const hit = ready.get(id);
  if (hit) return Promise.resolve(hit);
  const running = loading.get(id);
  if (running) return running;
  const promise = readFont(id).then((file) => ({ font: readSoundFont(file), sounds: new Map<string, AudioBuffer>() }));
  loading.set(id, promise);
  promise.then(
    (loaded) => {
      ready.set(id, loaded);
      loading.delete(id);
    },
    (err: unknown) => {
      loading.delete(id);
      useFonts.setState((s) => ({ failed: { ...s.failed, [id]: err instanceof Error ? err.message : "Could not load the SoundFont" } }));
    },
  );
  return promise;
}

export function readyFont(id: string) {
  const hit = ready.get(id);
  if (!hit && !useFonts.getState().failed[id]) loadFont(id).catch(() => undefined);
  return hit ?? null;
}

const lowestRate = 8000;
const highestRate = 96000;

export function fontBuffer(ctx: BaseAudioContext, { font, sounds }: LoadedFont, sample: FontSample) {
  const key = `${sample.start}:${sample.end}:${sample.rate}`;
  const hit = sounds.get(key);
  if (hit) return hit;
  const length = sample.end - sample.start;
  const buffer = ctx.createBuffer(1, length, Math.max(lowestRate, Math.min(highestRate, sample.rate)));
  const out = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) out[i] = (font.data[sample.start + i] as number) / 32768;
  sounds.set(key, buffer);
  return buffer;
}

export const dropFont = (id: string) => ready.delete(id);

export function forgetFonts() {
  ready.clear();
  useFonts.setState({ failed: {} });
}

export function fontInfo(instrument: string, list: StudioSoundFont[]) {
  const wanted = fontSound(instrument);
  if (!wanted) return null;
  const font = list.find((f) => f.id === wanted.id);
  const sound = font?.sounds.find((s) => s.bank === wanted.bank && s.program === wanted.program);
  return { ...wanted, font, name: sound?.name ?? "SoundFont", category: font?.name ?? "SoundFont" };
}
