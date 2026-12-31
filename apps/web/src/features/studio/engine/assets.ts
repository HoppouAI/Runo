import { create } from "zustand";
import { studioFontIds, studioSoundIds, type StudioDoc, type StudioRegion, type StudioSungNote } from "@runo/shared";
import { audioJob, Outdated } from "./audio-jobs";
import { downloadParts } from "./download";
import { forgetFonts, loadFont } from "./fonts";
import { dropLive, liveStem, wholeStem } from "./live-stems";
import { loadMuses } from "./muse";
import { measurePeaks, peakStep, type Peaks } from "./peaks";
import type { VoiceReading } from "./voice-read";
import { touched } from "./voice-render";
import { lanesOf, retimed, timeMap } from "./voice-time";

export const studioRate = 48000;
type Look = Pick<StudioRegion, "assetId" | "rate" | "semitones" | "reversed" | "sung">;

export const useAssets = create<{ version: number; failed: Record<string, string>; splitting: Record<string, string> }>(() => ({ version: 0, failed: {}, splitting: {} }));
const bump = () => useAssets.setState((s) => ({ version: s.version + 1 }));

const ready = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer>>();
const peaks = new WeakMap<AudioBuffer, Peaks>();
const readings = new Map<string, VoiceReading>();
const reading = new Map<string, Promise<VoiceReading>>();
const sungKeys = new WeakMap<StudioSungNote[], string>();
const needed = new Set<string>();
const current = new Set<string>();
const spares = 6;
let decoder: OfflineAudioContext | null = null;

export const decode = (data: ArrayBuffer) => (decoder ??= new OfflineAudioContext(2, 1, studioRate)).decodeAudioData(data);

export async function downloadAsset(id: string) {
  return decode(await downloadParts(id, `/api/studio/assets/${id}/audio`));
}

let readAsset = downloadAsset;
export const setAssetReader = (reader: (id: string) => Promise<AudioBuffer>) => {
  readAsset = reader;
};

export function putAsset(id: string, buffer: AudioBuffer) {
  ready.set(id, buffer);
  bump();
}

function sungKey(sung: StudioSungNote[] | null) {
  if (!sung) return "";
  let key = sungKeys.get(sung);
  if (key === undefined) {
    key = sung
      .filter(touched)
      .map((s) => [s.start, s.end, s.pitch, s.shift, s.drift, s.vibrato, s.formant, s.gain, s.muted ? 1 : 0, s.move, s.stretch].map((x) => Math.round(x * 1e4)).join(",") + s.lane)
      .join(";");
    if (key && !sung.some((s) => !s.lane)) key += ";alone";
    sungKeys.set(sung, key);
  }
  return key;
}

const isPlain = (r: Look) => r.rate === 1 && r.semitones === 0 && !r.reversed && !sungKey(r.sung);
const keyOf = (r: Look) => (isPlain(r) ? (r.assetId ?? "") : `${r.assetId}|${r.rate.toFixed(4)}|${r.semitones}|${r.reversed ? 1 : 0}|${sungKey(r.sung)}`);
const copyOf = (buffer: AudioBuffer) => Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c).slice());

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
      if (err instanceof Outdated) bump();
      else useAssets.setState((s) => ({ failed: { ...s.failed, [key]: err instanceof Error ? err.message : "Could not load the audio" } }));
      throw err;
    },
  );
  loading.set(key, promise);
  return promise;
}

export const splitOf = (region: Look) => (region.assetId ? useAssets.getState().splitting[region.assetId] : undefined);
const stillSplitting = () => Promise.reject(new Error("That part is not ready yet"));

export function holdStems(jobId: string, ids: string[]) {
  useAssets.setState((s) => ({ splitting: { ...s.splitting, ...Object.fromEntries(ids.map((id) => [id, jobId])) } }));
}

export function releaseStems(jobId: string) {
  const { splitting } = useAssets.getState();
  dropLive(Object.keys(splitting).filter((id) => splitting[id] === jobId));
  useAssets.setState((s) => ({ version: s.version + 1, splitting: Object.fromEntries(Object.entries(s.splitting).filter(([, job]) => job !== jobId)) }));
}

export const noteLive = bump;
export const liveRegion = (region: StudioRegion) => (region.assetId && !region.loop && splitOf(region) && isPlain(region) ? liveStem(region.assetId) : null);

export async function loadStems(doc: StudioDoc, ids: string[]) {
  for (const id of ids) {
    const whole = ready.has(id) ? null : wholeStem(id);
    if (!whole) continue;
    peaks.set(whole.buffer, whole.peaks);
    ready.set(id, whole.buffer);
  }
  const looks = doc.tracks.flatMap((t) => t.regions).filter((r) => r.assetId && ids.includes(r.assetId) && !isPlain(r));
  await Promise.allSettled([...ids.map(fetchAsset), ...looks.map((r) => changedRegion(r, r.assetId as string, keyOf(r)))]);
}

export const assetReady = (id: string) => ready.has(id);

export const loadAsset = (id: string) => (useAssets.getState().splitting[id] ? stillSplitting() : fetchAsset(id));

const fetchAsset = (id: string) => track(id, () => readAsset(id));

export const loadReading = (id: string): Promise<VoiceReading> => (useAssets.getState().splitting[id] ? stillSplitting() : listen(id));

function listen(id: string): Promise<VoiceReading> {
  const running = reading.get(id);
  if (running) return running;
  const promise = (async () => {
    const source = await fetchAsset(id);
    const done = await audioJob(() => ({ kind: "listen", channels: copyOf(source), sampleRate: source.sampleRate }));
    if (!done.reading) throw new Error("The notes could not be read");
    readings.set(id, done.reading);
    bump();
    return done.reading;
  })();
  reading.set(id, promise);
  promise.catch(() => reading.delete(id));
  return promise;
}

const heard = new WeakMap<AudioBuffer, Promise<VoiceReading | null>>();

export function readBuffer(buffer: AudioBuffer) {
  const running = heard.get(buffer);
  if (running) return running;
  const promise = audioJob(() => ({ kind: "listen", channels: copyOf(buffer), sampleRate: buffer.sampleRate })).then(
    (done) => done.reading ?? null,
    () => null,
  );
  heard.set(buffer, promise);
  void promise.then(() => setTimeout(bump));
  return promise;
}

export const voiceReading = (id: string) => readings.get(id) ?? null;

function changedRegion(region: Look, id: string, key: string) {
  return track(key, async () => {
    const source = await fetchAsset(id);
    const sung = (region.sung?.some((s) => s.lane || retimed(s)) ? region.sung : region.sung?.filter(touched)) ?? [];
    const voice = sung.length > 0 ? { reading: await listen(id), sung } : null;
    const { rate, semitones, reversed } = region;
    const outdated = () => current.size > 0 && !current.has(key) && !needed.has(key);
    const done = await audioJob(() => (outdated() ? null : { kind: "change", channels: copyOf(source), sampleRate: source.sampleRate, rate, semitones, reversed, voice }));
    const buffer = new AudioBuffer({ numberOfChannels: done.channels.length, length: Math.max(1, done.channels[0]?.length ?? 1), sampleRate: source.sampleRate });
    done.channels.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    if (done.peaks) peaks.set(buffer, done.peaks);
    return buffer;
  });
}

export function loadRegion(region: Look): Promise<AudioBuffer> {
  if (!region.assetId) return Promise.reject(new Error("No audio"));
  if (splitOf(region)) return stillSplitting();
  if (isPlain(region)) return loadAsset(region.assetId);
  const key = keyOf(region);
  needed.add(key);
  return changedRegion(region, region.assetId, key).finally(() => needed.delete(key));
}

export function regionBuffer(region: Look): AudioBuffer | null {
  if (!region.assetId || splitOf(region)) return null;
  const key = keyOf(region);
  const hit = ready.get(key);
  if (hit) return hit;
  if (!loading.has(key) && !useAssets.getState().failed[key]) (isPlain(region) ? loadAsset(key) : changedRegion(region, region.assetId, key)).catch(() => undefined);
  return null;
}

export type RegionWave = { peaks: Peaks; sampleRate: number; seconds: number; at: (time: number) => number };

export function regionWave(region: StudioRegion): RegionWave | null {
  const live = liveRegion(region);
  if (live) return { peaks: live.peaks, sampleRate: live.rate, seconds: live.frames / live.rate, at: (time) => time };
  const buffer = regionBuffer(region);
  if (buffer) return { peaks: bufferPeaks(buffer), sampleRate: buffer.sampleRate, seconds: buffer.duration, at: (time) => time };
  const source = region.assetId ? ready.get(region.assetId) : undefined;
  if (!source || splitOf(region)) return null;
  const { rate, reversed, sung } = region;
  const own = sung?.some(retimed) ? lanesOf(sung).get("") : undefined;
  const from = own ? timeMap(own, [0, 0], [source.duration, source.duration]).from : (time: number) => time;
  return { peaks: bufferPeaks(source), sampleRate: source.sampleRate, seconds: source.duration / rate, at: (time) => from(reversed ? source.duration - time * rate : time * rate) };
}

export const almostReady = (region: Look) => !!region.assetId && ready.has(region.assetId) && !regionBuffer(region) && loading.has(keyOf(region));

export function keepAssets(doc: StudioDoc) {
  void loadMuses(doc);
  current.clear();
  for (const t of doc.tracks) for (const r of t.regions) if (r.kind === "audio" && r.assetId) current.add(keyOf(r));
}

export function dropSpares() {
  const extra = [...ready.keys()].filter((key) => key.includes("|") && !current.has(key) && !needed.has(key));
  for (const key of extra.slice(0, Math.max(0, extra.length - spares))) ready.delete(key);
}

export const assetFailed = (region: Look, failed: Record<string, string>) => failed[keyOf(region)] ?? (region.assetId ? failed[region.assetId] : undefined);

export function assetBuffer(id: string | null) {
  return regionBuffer({ assetId: id, rate: 1, semitones: 0, reversed: false, sung: null });
}

export function assetArrived(id: string, doc: StudioDoc) {
  useAssets.setState((s) => ({ failed: Object.fromEntries(Object.entries(s.failed).filter(([key]) => key.split("|")[0] !== id)) }));
  reading.delete(id);
  void loadDoc(doc);
}

export async function loadDoc(doc: StudioDoc) {
  const work: Promise<unknown>[] = [...studioSoundIds(doc, false).map(loadAsset), ...studioFontIds(doc).map(loadFont), loadMuses(doc)];
  for (const t of doc.tracks) for (const r of t.regions) if (r.kind === "audio" && r.assetId) work.push(loadRegion(r));
  await Promise.allSettled(work);
}

export function bufferPeaks(buffer: AudioBuffer): Peaks {
  const hit = peaks.get(buffer);
  if (hit) return hit;
  const result = measurePeaks(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)));
  peaks.set(buffer, result);
  return result;
}

export function bufferPeak(buffer: AudioBuffer, from = 0, to = buffer.duration) {
  const { min, max } = bufferPeaks(buffer);
  let peak = 0;
  for (let i = Math.floor((from * buffer.sampleRate) / peakStep); i < Math.min(max.length, Math.ceil((to * buffer.sampleRate) / peakStep)); i++) peak = Math.max(peak, max[i] ?? 0, -(min[i] ?? 0));
  return peak;
}

export function forgetAssets() {
  ready.clear();
  readings.clear();
  reading.clear();
  current.clear();
  dropLive();
  forgetFonts();
  useAssets.setState({ version: 0, failed: {}, splitting: {} });
}
