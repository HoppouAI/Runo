import type { StudioSungNote } from "@runo/shared";
import { measurePeaks, type Peaks } from "./peaks";
import { mixDown, readVoice, type VoiceReading } from "./voice-read";
import { renderVoice } from "./voice-render";

type Change = { kind: "change"; channels: Float32Array[]; sampleRate: number; rate: number; semitones: number; reversed: boolean; voice: { reading: VoiceReading; sung: StudioSungNote[] } | null };
type Listen = { kind: "listen"; channels: Float32Array[]; sampleRate: number };
export type AudioWork = Change | Listen;
export type AudioJob = AudioWork & { id: number };
export type AudioDone = { id: number; channels: Float32Array[]; peaks?: Peaks; reading?: VoiceReading; error?: string };

const n = (data: Float32Array, i: number) => data[i] as number;

function padded(data: Float32Array, pad: number) {
  const out = new Float32Array(data.length + pad * 2);
  out.set(data, pad);
  return out;
}

function roughMatch(small: Float32Array, wanted: number, firsts: Int32Array, size: number) {
  let best = -Infinity;
  let pick = 0;
  for (let i = 0; i < firsts.length; i++) {
    const a = firsts[i] as number;
    let score = 0;
    let energy = 1e-6;
    for (let k = 0; k < size; k++) {
      const x = n(small, a + k);
      score += x * n(small, wanted + k);
      energy += x * x;
    }
    score /= Math.sqrt(energy);
    if (score > best) {
      best = score;
      pick = i;
    }
  }
  return pick;
}

function fineMatch(mono: Float32Array, rough: number, wanted: number, step: number, hop: number) {
  let best = -Infinity;
  let pick = 0;
  for (let shift = -step; shift <= step; shift++) {
    const a = rough + shift;
    let score = 0;
    for (let k = 0; k < hop; k += 3) score += n(mono, a + k) * n(mono, wanted + k);
    if (score > best) {
      best = score;
      pick = shift;
    }
  }
  return pick;
}

function addFrame(target: Float32Array, to: number, source: Float32Array, from: number, window: Float32Array) {
  for (let k = Math.max(0, -to); k < window.length; k++) target[to + k] = n(target, to + k) + n(source, from + k) * n(window, k);
}

function stretch(channels: Float32Array[], factor: number, sampleRate: number) {
  const length = (channels[0] as Float32Array).length;
  const frame = Math.round(sampleRate * 0.05);
  const hop = frame >> 1;
  const reach = Math.round(sampleRate * 0.012);
  const step = 8;
  const pad = Math.ceil((frame * 4 + reach * 4 + (frame + hop) / Math.min(1, factor)) / step) * step;
  const sources = channels.map((c) => padded(c, pad));
  const mono = new Float32Array(length + pad * 2);
  for (const c of sources) for (let i = 0; i < mono.length; i++) mono[i] = n(mono, i) + n(c, i);
  const small = new Float32Array(Math.ceil(mono.length / step));
  for (let i = 0; i < small.length; i++) {
    let sum = 0;
    for (let k = i * step, e = Math.min(mono.length, k + step); k < e; k++) sum += n(mono, k);
    small[i] = sum;
  }
  const window = new Float32Array(frame);
  for (let i = 0; i < frame; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame);
  const total = Math.max(1, Math.round(length * factor));
  const out = channels.map(() => new Float32Array(total + frame));
  const firsts = new Int32Array(Math.floor((reach * 2) / step) + 1);
  const lean = Math.sign(factor - 1) * Math.round(sampleRate * 0.008);
  const smallPad = pad / step;
  let previous = -hop;
  for (let to = -hop; to < total; to += hop) {
    const ideal = Math.round((to + hop) / factor - lean) - hop;
    let from = ideal;
    if (to >= 0) {
      const wanted = previous + hop;
      for (let i = 0; i < firsts.length; i++) firsts[i] = Math.round((ideal - reach + i * step) / step) + smallPad;
      const rough = ideal - reach + step * roughMatch(small, Math.round(wanted / step) + smallPad, firsts, hop / step);
      from = rough + fineMatch(mono, rough + pad, wanted + pad, step, hop);
    }
    for (let c = 0; c < sources.length; c++) addFrame(out[c] as Float32Array, to, sources[c] as Float32Array, from + pad, window);
    previous = from;
  }
  return out.map((c) => c.slice(0, total));
}

function resample(data: Float32Array, ratio: number) {
  const source = padded(data, 4);
  const out = new Float32Array(Math.max(1, Math.round(data.length / ratio)));
  const last = data.length + 2;
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const k = Math.floor(pos);
    if (k > last) break;
    const f = pos - k;
    const a = n(source, k + 3);
    const b = n(source, k + 4);
    const c = n(source, k + 5);
    const d = k + 6 < source.length ? n(source, k + 6) : 0;
    out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  return out;
}

function processAudio(job: Change) {
  const pitch = Math.pow(2, job.semitones / 12);
  const factor = pitch / job.rate;
  const source = job.voice ? renderVoice(job.channels, mixDown(job.channels), job.sampleRate, job.voice.reading, job.voice.sung) : job.channels;
  let channels = Math.abs(factor - 1) < 1e-4 ? source : stretch(source, factor, job.sampleRate);
  if (Math.abs(pitch - 1) > 1e-4) channels = channels.map((c) => resample(c, pitch));
  if (job.reversed) for (const c of channels) c.reverse();
  return channels;
}

function work(job: AudioJob): AudioDone {
  if (job.kind === "listen") return { id: job.id, channels: [], reading: readVoice(mixDown(job.channels), job.sampleRate) };
  const channels = processAudio(job);
  return { id: job.id, channels, peaks: measurePeaks(channels) };
}

self.onmessage = (e: MessageEvent<AudioJob>) => {
  let done: AudioDone;
  try {
    done = work(e.data);
  } catch (err) {
    done = { id: e.data.id, channels: [], error: err instanceof Error ? err.message : "The audio could not be processed" };
  }
  (self as unknown as Worker).postMessage(done, done.channels.map((c) => c.buffer));
};
