import { create } from "zustand";
import { studioAssetIds, type StudioAsset, type StudioDoc, type StudioRegion } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import type { StretchDone, StretchJob } from "./stretch-worker";

export const studioRate = 48000;
export const peakStep = 256;
export type Peaks = { min: Float32Array; max: Float32Array };
type Look = Pick<StudioRegion, "assetId" | "rate" | "semitones" | "reversed">;

export const useAssets = create<{ version: number; failed: Record<string, string> }>(() => ({ version: 0, failed: {} }));
const bump = () => useAssets.setState((s) => ({ version: s.version + 1 }));

const ready = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer>>();
const peaks = new WeakMap<AudioBuffer, Peaks>();
const waiting = new Map<number, (d: StretchDone) => void>();
let decoder: OfflineAudioContext | null = null;
let worker: Worker | null = null;
let jobs = 0;

const decode = (data: ArrayBuffer) => (decoder ??= new OfflineAudioContext(2, 1, studioRate)).decodeAudioData(data);
const isPlain = (r: Look) => r.rate === 1 && r.semitones === 0 && !r.reversed;
const keyOf = (r: Look) => (isPlain(r) ? (r.assetId ?? "") : `${r.assetId}|${r.rate.toFixed(4)}|${r.semitones}|${r.reversed ? 1 : 0}`);

function track(key: string, make: () => Promise<AudioBuffer>) {
  const hit = ready.get(key);
  if (hit) return Promise.resolve(hit);
  const running = loading.get(key);
  if (running) return running;
  const promise = make().then(
    (buffer) => {
      ready.set(key, buffer);
      loading.delete(key);
      bump();
      return buffer;
    },
    (err: unknown) => {
      loading.delete(key);
      useAssets.setState((s) => ({ failed: { ...s.failed, [key]: err instanceof Error ? err.message : "Could not load the audio" } }));
      throw err;
    },
  );
  loading.set(key, promise);
  return promise;
}

export function loadAsset(id: string) {
  return track(id, async () => {
    const res = await fetch(`/api/studio/assets/${id}/audio`);
    if (!res.ok) throw new Error("That audio file is missing");
    return decode(await res.arrayBuffer());
  });
}

function stretchInWorker(job: Omit<StretchJob, "id">) {
  worker ??= new Worker(new URL("./stretch-worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<StretchDone>) => {
    waiting.get(e.data.id)?.(e.data);
    waiting.delete(e.data.id);
  };
  const id = ++jobs;
  return new Promise<Float32Array[]>((resolve) => {
    waiting.set(id, (d) => resolve(d.channels));
    worker?.postMessage({ ...job, id }, job.channels.map((c) => c.buffer));
  });
}

export function loadRegion(region: Look): Promise<AudioBuffer> {
  if (!region.assetId) return Promise.reject(new Error("No audio"));
  if (isPlain(region)) return loadAsset(region.assetId);
  const id = region.assetId;
  return track(keyOf(region), async () => {
    const source = await loadAsset(id);
    const channels = Array.from({ length: source.numberOfChannels }, (_, c) => source.getChannelData(c).slice());
    const out = await stretchInWorker({ channels, sampleRate: source.sampleRate, rate: region.rate, semitones: region.semitones, reversed: region.reversed });
    const buffer = new AudioBuffer({ numberOfChannels: out.length, length: Math.max(1, out[0]?.length ?? 1), sampleRate: source.sampleRate });
    out.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    return buffer;
  });
}

export function regionBuffer(region: Look): AudioBuffer | null {
  if (!region.assetId) return null;
  const key = keyOf(region);
  const hit = ready.get(key);
  if (hit) return hit;
  if (!loading.has(key) && !useAssets.getState().failed[key]) loadRegion(region).catch(() => undefined);
  return null;
}

export const assetFailed = (region: Look, failed: Record<string, string>) => failed[keyOf(region)] ?? (region.assetId ? failed[region.assetId] : undefined);

export function assetBuffer(id: string | null) {
  return regionBuffer({ assetId: id, rate: 1, semitones: 0, reversed: false });
}

export async function loadDoc(doc: StudioDoc) {
  const work: Promise<unknown>[] = studioAssetIds(doc).map(loadAsset);
  for (const t of doc.tracks) for (const r of t.regions) if (r.kind === "audio" && r.assetId) work.push(loadRegion(r));
  await Promise.allSettled(work);
}

export function bufferPeaks(buffer: AudioBuffer): Peaks {
  const hit = peaks.get(buffer);
  if (hit) return hit;
  const count = Math.ceil(buffer.length / peakStep);
  const min = new Float32Array(count);
  const max = new Float32Array(count);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < count; i++) {
    let low = 0;
    let high = 0;
    const end = Math.min(buffer.length, (i + 1) * peakStep);
    for (const data of channels) {
      for (let k = i * peakStep; k < end; k++) {
        const x = data[k] as number;
        if (x < low) low = x;
        if (x > high) high = x;
      }
    }
    min[i] = low;
    max[i] = high;
  }
  const result = { min, max };
  peaks.set(buffer, result);
  return result;
}

export function bufferPeak(buffer: AudioBuffer, from = 0, to = buffer.duration) {
  const { min, max } = bufferPeaks(buffer);
  let peak = 0;
  for (let i = Math.floor((from * buffer.sampleRate) / peakStep); i < Math.min(max.length, Math.ceil((to * buffer.sampleRate) / peakStep)); i++) peak = Math.max(peak, max[i] ?? 0, -(min[i] ?? 0));
  return peak;
}

export type LoadedAsset = { asset: StudioAsset; buffer: AudioBuffer };

export async function uploadAsset(file: Blob, name: string, onProgress?: (ratio: number) => void, known?: AudioBuffer): Promise<LoadedAsset> {
  const buffer: AudioBuffer =
    known ??
    (await decode(await file.arrayBuffer()).catch(() => {
      throw new Error(`${name} could not be read as audio`);
    }));
  const chunkId = await uploadChunked(file, name, (t) => onProgress?.(t.ratio));
  const asset = await api.post<StudioAsset>("/studio/assets", { chunkId, name });
  ready.set(asset.id, buffer);
  bump();
  return { asset, buffer };
}

export async function songAsset(songId: string): Promise<LoadedAsset> {
  const asset = await api.post<StudioAsset>("/studio/assets/from-song", { songId });
  return { asset, buffer: await loadAsset(asset.id) };
}

export function forgetAssets() {
  ready.clear();
  useAssets.setState({ version: 0, failed: {} });
}
