import type { StudioTrack } from "@runo/shared";
import { loadRegion } from "./assets";
import { tempoOf } from "./tempo";

const majorShape = [0.238, 0.006, 0.111, 0.006, 0.137, 0.094, 0.016, 0.214, 0.009, 0.08, 0.008, 0.081];
const minorShape = [0.22, 0.006, 0.104, 0.123, 0.019, 0.103, 0.012, 0.214, 0.062, 0.022, 0.061, 0.052];
const size = 4096;
export const fftSize = size;

export function fft(re: Float64Array, im: Float64Array) {
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i >= j) continue;
    [re[i], re[j]] = [re[j] as number, re[i] as number];
    [im[i], im[j]] = [im[j] as number, im[i] as number];
  }
  for (let span = 2; span <= size; span <<= 1) {
    const half = span >> 1;
    for (let k = 0; k < half; k++) {
      const angle = (-2 * Math.PI * k) / span;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      for (let a = k; a < size; a += span) {
        const b = a + half;
        const x = (re[b] as number) * c - (im[b] as number) * s;
        const y = (re[b] as number) * s + (im[b] as number) * c;
        re[b] = (re[a] as number) - x;
        im[b] = (im[a] as number) - y;
        re[a] = (re[a] as number) + x;
        im[a] = (im[a] as number) + y;
      }
    }
  }
}

export function chroma(samples: Float32Array, sampleRate: number, into = new Float64Array(12)) {
  const slim = Math.max(1, Math.round(sampleRate / 12000));
  const rate = sampleRate / slim;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const level = new Float64Array(size / 2);
  for (let start = 0; start + size * slim <= samples.length; start += (size * slim) / 2) {
    let energy = 0;
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (let k = 0; k < slim; k++) sum += samples[start + i * slim + k] as number;
      const x = sum / slim;
      energy += x * x;
      re[i] = x * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
      im[i] = 0;
    }
    if (energy / size < 1e-6) continue;
    fft(re, im);
    let top = 0;
    for (let i = 0; i < size / 2; i++) {
      level[i] = Math.hypot(re[i] as number, im[i] as number);
      top = Math.max(top, level[i] as number);
    }
    const last = Math.min(size / 2 - 2, Math.floor((1600 * size) / rate));
    for (let i = Math.ceil((75 * size) / rate); i < last; i++) {
      const [a, b, c] = [level[i - 1] as number, level[i] as number, level[i + 1] as number];
      if (b < a || b < c || b < top * 0.05) continue;
      const bin = i + (a - c) / (2 * (a + c - 2 * b) || 1);
      const note = 69 + 12 * Math.log2((bin * rate) / size / 440);
      for (let h = 1; h <= 5; h++) {
        const root = note - 12 * Math.log2(h);
        const near = Math.round(root);
        const at = ((near % 12) + 12) % 12;
        into[at] = (into[at] as number) + 0.6 ** (h - 1) * Math.sqrt(b / top) * Math.cos((root - near) * Math.PI) ** 2;
      }
    }
  }
  return into;
}

function match(notes: Float64Array, shape: number[], root: number) {
  const mean = notes.reduce((a, x) => a + x, 0) / 12;
  const middle = shape.reduce((a, x) => a + x, 0) / 12;
  let top = 0;
  let a = 0;
  let b = 0;
  for (let i = 0; i < 12; i++) {
    const x = (notes[(i + root) % 12] as number) - mean;
    const y = (shape[i] as number) - middle;
    top += x * y;
    a += x * x;
    b += y * y;
  }
  return top / Math.sqrt(a * b || 1);
}

export function keyOf(notes: Float64Array) {
  if (notes.every((x) => x === 0)) return null;
  const options = Array.from({ length: 12 }, (_, key) => [
    { key, scale: "major" as const, score: match(notes, majorShape, key) },
    { key, scale: "minor" as const, score: match(notes, minorShape, key) },
  ]).flat();
  return options.reduce((best, o) => (o.score > best.score ? o : best));
}

async function detectTempo(track: StudioTrack) {
  const longest = track.regions.filter((r) => r.kind === "audio").sort((a, b) => b.length - a.length)[0];
  if (!longest) return null;
  const buffer = await loadRegion(longest);
  return tempoOf(buffer.getChannelData(0).subarray(Math.floor(longest.offset * buffer.sampleRate)), buffer.sampleRate);
}

export async function detectSong(track: StudioTrack) {
  const found = await detectKey(track);
  return found && { key: found.key, scale: found.scale, bpm: await detectTempo(track) };
}

async function detectKey(track: StudioTrack) {
  const notes = new Float64Array(12);
  let left = 120;
  const seen = new Set<string>();
  for (const region of track.regions) {
    if (region.kind !== "audio" || left <= 0) continue;
    const mark = `${region.assetId}:${region.offset.toFixed(1)}:${region.semitones}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    const buffer = await loadRegion(region);
    const data = buffer.getChannelData(0);
    const from = Math.floor(region.offset * buffer.sampleRate);
    chroma(data.subarray(from, Math.min(data.length, from + left * buffer.sampleRate)), buffer.sampleRate, notes);
    left -= buffer.duration - region.offset;
    await new Promise((r) => setTimeout(r, 0));
  }
  return keyOf(notes);
}
