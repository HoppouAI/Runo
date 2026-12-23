import type { StudioDoc } from "@runo/shared";
import { docLength, secondsPerBeat } from "../model";
import { loadDoc } from "./assets";
import { loadWorklets, MasterStrip, TrackStrip } from "./graph";
import { scheduleTrack } from "./schedule";

export type RenderOptions = { from?: number; to?: number; tail?: number; trackIds?: string[]; master?: boolean; sampleRate?: number };

export async function renderDoc(doc: StudioDoc, options: RenderOptions = {}): Promise<AudioBuffer> {
  const sampleRate = options.sampleRate ?? 48000;
  const from = options.from ?? 0;
  const to = options.to ?? docLength(doc);
  if (to - from < 0.01) throw new Error("There is nothing to export yet");
  const spb = secondsPerBeat(doc.bpm);
  const lead = doc.tracks.some((t) => t.tune.on && t.type === "audio") ? 0.1 : 0;
  const seconds = lead + (to - from) * spb + (options.tail ?? 2);
  await loadDoc(doc);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  await loadWorklets(ctx);
  const wanted = options.trackIds ? new Set(options.trackIds) : null;
  const mix = options.master === false ? { ...doc, master: { ...doc.master, preset: "", eqOn: false, volume: 0 } } : doc;
  const master = new MasterStrip(ctx, ctx.destination);
  master.update(mix.master, false);
  const used = wanted ? { ...mix, tracks: mix.tracks.filter((t) => wanted.has(t.id)).map((t) => ({ ...t, solo: false, mute: false })) } : mix;
  const timeOf = (beat: number) => lead + (beat - from) * spb;
  for (const track of used.tracks) {
    if (track.regions.length === 0) continue;
    const strip = new TrackStrip(ctx, () => doc.bpm, master.input, master.reverb);
    strip.update(track, used, false);
    strip.sync(lead, from);
    strip.automate(track, from, to, timeOf, true);
    scheduleTrack(ctx, strip.input, track, used, { from, to, until: to, fresh: true, timeOf: (beat) => timeOf(beat) - strip.delay });
  }
  const audio = await ctx.startRendering();
  return lead ? cut(audio, Math.round(lead * sampleRate), audio.length) : audio;
}

function cut(buffer: AudioBuffer, from: number, to: number) {
  const out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: Math.max(1, to - from), sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(from, to), c);
  return out;
}

export function trimTail(buffer: AudioBuffer, keepSeconds: number, floor = 0.0004) {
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

export function encodeWav(channels: Float32Array[], sampleRate: number, bits: 16 | 24 = 24) {
  const frames = channels[0]?.length ?? 0;
  const bytes = bits / 8;
  const block = channels.length * bytes;
  const view = new DataView(new ArrayBuffer(44 + frames * block));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + frames * block, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * block, true);
  view.setUint16(32, block, true);
  view.setUint16(34, bits, true);
  text(36, "data");
  view.setUint32(40, frames * block, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const c of channels) {
      const x = Math.max(-1, Math.min(1, c[i] ?? 0));
      if (bits === 16) view.setInt16(at, Math.round(x * 32767), true);
      else {
        const n = Math.round(x * 8388607);
        view.setUint8(at, n & 255);
        view.setUint8(at + 1, (n >> 8) & 255);
        view.setUint8(at + 2, (n >> 16) & 255);
      }
      at += bytes;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

export const bufferToWav = (buffer: AudioBuffer, bits: 16 | 24 = 24) =>
  encodeWav(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), buffer.sampleRate, bits);

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, " ").trim();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
