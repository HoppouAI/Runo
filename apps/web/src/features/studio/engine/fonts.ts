import { create } from "zustand";
import { fontKey, fontSound, museFont, museSoundById, type StudioSoundFont } from "@runo/shared";
import { readSoundFont, type FontSample, type SoundFont } from "./sf2";

export type LoadedFont = { id: string; font: SoundFont; sounds: Map<string, AudioBuffer>; opening: Map<string, Promise<AudioBuffer>> };

export const useFonts = create<{ list: StudioSoundFont[]; failed: Record<string, string> }>(() => ({ list: [], failed: {} }));

const ready = new Map<string, LoadedFont>();
const loading = new Map<string, Promise<LoadedFont>>();

const isMuse = (id: string) => id.startsWith(`${museFont}-`);

let readFont = async (id: string) => {
  const res = await fetch(isMuse(id) ? `/api/studio/soundfonts/${id.replaceAll("-", "/")}` : `/api/studio/assets/${id}/audio`);
  if (!res.ok) throw new Error(isMuse(id) ? "The MuseScore sounds could not load, so Runo's own play for now" : "That SoundFont is missing");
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
  const promise = readFont(id).then((file): LoadedFont => ({ id, font: readSoundFont(file, isMuse(id)), sounds: new Map(), opening: new Map() }));
  loading.set(id, promise);
  promise.then(
    (loaded) => {
      ready.set(id, loaded);
      loading.delete(id);
    },
    (err: unknown) => {
      loading.delete(id);
      fail(id, err instanceof Error ? err.message : "Could not load the SoundFont");
    },
  );
  return promise;
}

const fail = (id: string, message: string) => useFonts.setState((s) => ({ failed: { ...s.failed, [id]: message } }));

export function readyFont(id: string) {
  const hit = ready.get(id);
  if (!hit && !useFonts.getState().failed[id]) loadFont(id).catch(() => undefined);
  return hit ?? null;
}

const lowestRate = 8000;
const highestRate = 96000;

const keyOf = (sample: FontSample) => `${sample.start}:${sample.end}:${sample.rate}`;

export const isOpen = ({ font, sounds }: LoadedFont, sample: FontSample) => !font.packed || sounds.has(keyOf(sample));

export function openSample({ id, font, sounds, opening }: LoadedFont, sample: FontSample) {
  const key = keyOf(sample);
  const hit = sounds.get(key);
  if (hit) return Promise.resolve(hit);
  const running = opening.get(key);
  if (running) return running;
  if (!font.packed) return Promise.reject(new Error("That SoundFont is not compressed"));
  const promise = new OfflineAudioContext(1, 1, sample.rate).decodeAudioData(font.packed.slice(sample.start, sample.end).buffer);
  opening.set(key, promise);
  promise.then(
    (buffer) => {
      sounds.set(key, buffer);
      opening.delete(key);
    },
    () => fail(id, "This browser can't open the MuseScore sounds, so Runo's own play instead"),
  );
  return promise;
}

export function fontBuffer(ctx: BaseAudioContext, { font, sounds }: LoadedFont, sample: FontSample) {
  const key = keyOf(sample);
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
  const muse = museSoundById(instrument);
  if (wanted.id === museFont) return { ...wanted, font: null, key: fontKey(wanted), name: muse?.name ?? "MuseScore sound", category: muse?.category ?? "MuseScore" };
  const font = list.find((f) => f.id === wanted.id);
  const sound = font?.sounds.find((s) => s.bank === wanted.bank && s.program === wanted.program);
  return { ...wanted, font, key: wanted.id, name: sound?.name ?? "SoundFont", category: font?.name ?? "SoundFont" };
}
