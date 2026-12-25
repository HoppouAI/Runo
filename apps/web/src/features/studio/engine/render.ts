import type { StudioDoc, StudioExportPart } from "@runo/shared";
import { secondsPerBeat } from "../model";
import { loadDoc } from "./assets";
import { measureLags } from "./fx-core";
import { headSeconds, renderMaster, renderTrack, sampleRate, type Progress, type Shot } from "./render-stages";
import { encodeWav } from "./wav";

type Save = (index: number, wav: Uint8Array<ArrayBuffer>) => void | Promise<void>;
export type RenderOptions = { onProgress?: Progress; stopped?: () => boolean };

const tries = 3;

let room = () => {
  const { hardwareConcurrency: cores = 4, deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  return { lanes: Math.min(4, cores - 1), bytes: deviceMemory * 2 ** 27 };
};
export const setRoom = (next: typeof room) => {
  room = next;
};

function lanes(seconds: number, jobs: number) {
  const { lanes: most, bytes } = room();
  return Math.max(1, Math.min(jobs, most, Math.floor(bytes / (seconds * sampleRate * 24))));
}

async function inLanes<T>(items: T[], count: number, work: (item: T, index: number) => Promise<void>) {
  const waiting = [...items.entries()];
  const lane = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) await work(next[1], next[0]);
  };
  await Promise.all(Array.from({ length: count }, lane));
}

function heardTracks(doc: StudioDoc, trackIds: string[] | null) {
  const filled = doc.tracks.filter((t) => t.regions.length > 0);
  if (trackIds) return filled.filter((t) => trackIds.includes(t.id)).map((t) => ({ ...t, solo: false, mute: false }));
  const soloed = doc.tracks.some((t) => t.solo);
  return filled.filter((t) => !t.mute && (!soloed || t.solo));
}

export async function renderParts(doc: StudioDoc, parts: StudioExportPart[], save: Save, { onProgress, stopped }: RenderOptions = {}) {
  const single = parts.every((p) => p.trackIds?.length === 1);
  const longest = Math.max(...parts.map((p) => (p.to - p.from) * secondsPerBeat(doc.bpm) + p.tail));
  const done = parts.map(() => 0);
  await inLanes(parts, single ? lanes(longest, parts.length) : 1, async (part, index) => {
    const audio = await renderPart(doc, part, {
      stopped,
      onProgress: (ratio) => {
        done[index] = ratio;
        onProgress?.(done.reduce((a, b) => a + b, 0) / parts.length);
      },
    });
    await save(index, bufferToWav(audio));
  });
}

export async function renderPart(doc: StudioDoc, part: StudioExportPart, { onProgress, stopped }: RenderOptions = {}): Promise<AudioBuffer> {
  const { from, to } = part;
  if (to - from < 0.01) throw new Error("There is nothing to export yet");
  const spb = secondsPerBeat(doc.bpm);
  const tracks = heardTracks(doc, part.trackIds);
  const used: StudioDoc = { ...doc, tracks, master: part.master ? doc.master : { ...doc.master, preset: "", eqOn: false, volume: 0 } };
  await Promise.all([loadDoc(used), measureLags()]);
  const shot: Shot = { doc: used, from, to, spb, seconds: headSeconds() + (to - from) * spb + part.tail };

  const done = tracks.map(() => 0);
  const progress = (index: number, ratio: number) => {
    done[index] = ratio;
    onProgress?.((done.reduce((a, b) => a + b, 0) / tracks.length) * 0.9);
  };
  let dry: AudioBuffer | null = null;
  let send: AudioBuffer | null = null;
  let adding = Promise.resolve();
  await inLanes(tracks, lanes(shot.seconds, tracks.length), async (track, index) => {
    if (stopped?.()) throw new Error("Export stopped");
    const heard = await again(() => renderTrack(track, shot, (ratio) => progress(index, ratio)));
    adding = adding.then(async () => {
      if (track.reverb > 0) send = await addTo(send, heard, track.reverb * 0.9);
      dry = await addTo(dry, heard, 1);
    });
    await adding;
    progress(index, 1);
  });
  const mixed = await again(() => renderMaster(dry, send, shot));
  onProgress?.(1);
  const audio = cut(mixed, Math.round(headSeconds() * sampleRate), mixed.length);
  return part.trim ? trimTail(audio, (to - from) * spb) : audio;
}

async function again<T>(work: () => Promise<T>) {
  for (let left = tries - 1; ; left--) {
    try {
      return await work();
    } catch (err) {
      if (left <= 0) throw err;
    }
  }
}

async function addTo(sum: AudioBuffer | null, part: AudioBuffer, gain: number) {
  const target = sum ?? new AudioBuffer({ numberOfChannels: 2, length: part.length, sampleRate: part.sampleRate });
  const block = 1 << 20;
  for (let from = 0; from < part.length; from += block) {
    for (let c = 0; c < 2; c++) {
      const out = target.getChannelData(c);
      const data = part.getChannelData(c);
      const to = Math.min(part.length, from + block);
      for (let i = from; i < to; i++) out[i] = (out[i] as number) + (data[i] as number) * gain;
    }
    await new Promise((r) => setTimeout(r));
  }
  return target;
}

function cut(buffer: AudioBuffer, from: number, to: number) {
  const out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: Math.max(1, to - from), sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(from, to), c);
  return out;
}

function trimTail(buffer: AudioBuffer, keepSeconds: number, floor = 0.0004) {
  let last = Math.min(buffer.length, Math.ceil(keepSeconds * buffer.sampleRate));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = data.length - 1; i > last; i--) {
      if (Math.abs(data[i] as number) < floor) continue;
      last = i;
      break;
    }
  }
  return last >= buffer.length - 1 ? buffer : cut(buffer, 0, last);
}

export const bufferToWav = (buffer: AudioBuffer, bits: 16 | 24 = 24) =>
  encodeWav(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), buffer.sampleRate, bits);

export const wavBlob = (wav: Uint8Array<ArrayBuffer>) => new Blob([wav], { type: "audio/wav" });

export function saveUrl(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, " ").trim();
  a.click();
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  saveUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
