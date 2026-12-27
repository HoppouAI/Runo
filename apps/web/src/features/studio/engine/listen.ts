import type { StudioHeard, StudioHeardVoice, StudioMixPart } from "@runo/shared";
import { chroma, fft, fftSize, keyOf } from "./key";
import { tempoOf } from "./tempo";
import { loudOf, mixDown, readVoice, sungFrom } from "./voice-read";

const n = (data: ArrayLike<number>, i: number) => data[i] as number;
const toDb = (gain: number) => (gain > 1e-5 ? Math.round(200 * Math.log10(gain)) / 10 : -100);

const bands: [string, number, number][] = [
  ["sub_20_60", 20, 60],
  ["bass_60_200", 60, 200],
  ["low_mids_200_500", 200, 500],
  ["mids_500_2k", 500, 2000],
  ["presence_2k_6k", 2000, 6000],
  ["air_6k_16k", 6000, 16000],
];

function peakAndLoudness(channels: Float32Array[], from: number, to: number) {
  let peak = 0;
  let sum = 0;
  for (const data of channels) {
    for (let i = from; i < to; i++) {
      const x = n(data, i);
      peak = Math.max(peak, Math.abs(x));
      sum += x * x;
    }
  }
  return { peakDb: toDb(peak), loudnessDb: toDb(Math.sqrt(sum / Math.max(1, (to - from) * channels.length))) };
}

const keyFound = (mono: Float32Array, sampleRate: number) => {
  const found = keyOf(chroma(mono.subarray(0, sampleRate * 120), sampleRate));
  return found && { key: found.key, scale: found.scale };
};

export function hearSound(channels: Float32Array[], sampleRate: number, fromSeconds = 0, toSeconds = Infinity): StudioHeard {
  const length = channels[0]?.length ?? 0;
  const from = Math.min(length, Math.floor(fromSeconds * sampleRate));
  const to = Math.min(length, Number.isFinite(toSeconds) ? Math.ceil(toSeconds * sampleRate) : length);
  const mono = mixDown(channels.map((c) => c.subarray(from, to)));
  return { seconds: length / sampleRate, ...peakAndLoudness(channels, from, to), bpm: tempoOf(mono, sampleRate), key: keyFound(mono, sampleRate) };
}

export function hearVoice(channels: Float32Array[], sampleRate: number): StudioHeardVoice {
  const mono = mixDown(channels);
  const reading = readVoice(mono, sampleRate);
  const notes = sungFrom(reading);
  const pitches = Array.from(reading.notes, (x) => Math.round(x * 1000) / 1000);
  return { notes, loud: Object.fromEntries(notes.map((s) => [s.id, loudOf(reading, s)])), step: reading.step, pitches, key: keyFound(mono, sampleRate) };
}

function tone(mono: Float32Array, sampleRate: number) {
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const sums = bands.map(() => 0);
  const hop = Math.max(fftSize, Math.floor(mono.length / 600));
  for (let start = 0; start + fftSize <= mono.length; start += hop) {
    for (let i = 0; i < fftSize; i++) {
      re[i] = n(mono, start + i) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / fftSize));
      im[i] = 0;
    }
    fft(re, im);
    bands.forEach(([, low, high], b) => {
      const last = Math.min(fftSize / 2, Math.floor((high * fftSize) / sampleRate));
      for (let i = Math.ceil((low * fftSize) / sampleRate); i < last; i++) sums[b] = n(sums, b) + n(re, i) ** 2 + n(im, i) ** 2;
    });
  }
  const total = sums.reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(bands.map(([name], b) => [name, toDb(Math.sqrt(n(sums, b) / total))]));
}

export function measureMix(channels: Float32Array[], sampleRate: number, barSeconds: number): Omit<StudioMixPart, "name" | "lufs" | "peakDb"> {
  const left = channels[0] ?? new Float32Array(1);
  const right = channels[1] ?? left;
  let both = 0;
  let a = 0;
  let b = 0;
  for (let i = 0; i < left.length; i++) {
    both += n(left, i) * n(right, i);
    a += n(left, i) ** 2;
    b += n(right, i) ** 2;
  }
  const size = Math.max(1, Math.round(barSeconds * sampleRate));
  const bars = Array.from({ length: Math.min(600, Math.ceil(left.length / size)) }, (_, k) => peakAndLoudness(channels, k * size, Math.min(left.length, (k + 1) * size)).loudnessDb);
  return { correlation: Math.round((both / Math.sqrt(a * b || 1)) * 100) / 100, bands: tone(mixDown(channels), sampleRate), bars };
}
