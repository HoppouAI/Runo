import { fourier } from "./fft";
import { view } from "./simd";

export type Stereo = [Float32Array, Float32Array];

export const rate = 48000;
const size = 2048;
const hop = 960;
export const frameSeconds = hop / rate;
export const bandCount = 24;
const lowest = 70;
const highest = 16000;
const edges = Array.from({ length: bandCount + 1 }, (_, i) => lowest * (highest / lowest) ** (i / bandCount));
export const bandCenters = edges.slice(0, bandCount).map((e, i) => Math.sqrt(e * (edges[i + 1] as number)));
const groups: [number, number][] = [[0, 6], [6, 13], [13, 18], [18, 24]];

const at = (data: ArrayLike<number>, i: number) => data[i] as number;
const toDb = (power: number) => 10 * Math.log10(power + 1e-10);

const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
const bandOf = Int8Array.from({ length: size / 2 }, (_, k) => edges.findLastIndex((e) => (k * rate) / size >= e)).map((b) => (b >= bandCount ? -1 : b));

export type Picture = { frames: number; mid: Float32Array; side: Float32Array };

export function picture([left, right]: Stereo): Picture {
  const frames = Math.max(1, Math.floor((left.length - size) / hop) + 1);
  const mid = new Float32Array(frames * bandCount);
  const side = new Float32Array(frames * bandCount);
  const fft = fourier(size);
  const [re, im] = [view(fft.re, size), view(fft.im, size)];
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < size; i++) {
      const l = left[f * hop + i] ?? 0;
      const r = right[f * hop + i] ?? 0;
      const w = window[i] as number;
      re[i] = ((l + r) / 2) * w;
      im[i] = ((l - r) / 2) * w;
    }
    fft.run();
    for (let k = 1; k < size / 2; k++) {
      const band = bandOf[k] as number;
      if (band < 0) continue;
      const kr = re[k] as number;
      const ki = im[k] as number;
      const mr = re[size - k] as number;
      const mi = im[size - k] as number;
      const cell = f * bandCount + band;
      mid[cell] = (mid[cell] as number) + ((kr + mr) ** 2 + (ki - mi) ** 2) / size / size;
      side[cell] = (side[cell] as number) + ((ki + mi) ** 2 + (mr - kr) ** 2) / size / size;
    }
  }
  return { frames, mid, side };
}

const sorted = (values: number[]) => values.sort((a, b) => a - b);
const pick = (values: number[], q: number) => values[Math.min(values.length - 1, Math.max(0, Math.round(q * (values.length - 1))))] ?? 0;
export const mean = (values: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += at(values, i);
  return values.length ? sum / values.length : 0;
};

export type Sound = {
  loud: number;
  peak: number;
  tone: number[];
  width: number[];
  levels: number[][];
  falls: number[][];
  punch: number[];
  tracks: Float32Array[];
};

const levelMarks = [0.1, 0.25, 0.5, 0.75, 0.9, 0.97];
const fallMarks = [0.03, 0.1, 0.25, 0.75, 0.9, 0.97];
const fallFrames = 4;

export function measure(sound: Stereo, bands = bandCount): Sound {
  const { frames, mid, side } = picture(sound);
  const whole = Array.from({ length: frames }, (_, f) => {
    let sum = 0;
    for (let b = 0; b < bands; b++) sum += at(mid, f * bandCount + b) + at(side, f * bandCount + b);
    return toDb(sum);
  });
  const top = pick(sorted([...whole]), 0.95);
  const heard = whole.map((w) => w > top - 40);
  const active = Math.max(1, heard.filter(Boolean).length);
  const middle = Array.from({ length: bandCount }, () => 0);
  const sides = Array.from({ length: bandCount }, () => 0);
  for (let f = 0; f < frames; f++) {
    if (!heard[f]) continue;
    for (let b = 0; b < bands; b++) {
      middle[b] = at(middle, b) + at(mid, f * bandCount + b) / active;
      sides[b] = at(sides, b) + at(side, f * bandCount + b) / active;
    }
  }
  const tone = middle.slice(0, bands).map(toDb);
  const sum = (data: ArrayLike<number>, from: number, to: number, start = 0) => {
    let total = 0;
    for (let b = from; b < Math.min(to, bands); b++) total += at(data, start + b);
    return total;
  };
  const used = groups.filter(([from]) => from < bands - 1);
  const tracks = [...used.map(([from, to]) => Float32Array.from({ length: frames }, (_, f) => toDb(sum(mid, from, to, f * bandCount) + sum(side, from, to, f * bandCount)))), Float32Array.from(whole)];
  const floors = tracks.map((t) => pick(sorted([...t]), 0.95) - 55);
  const levels = tracks.map((t, i) => {
    const list = sorted([...t].map((x) => Math.max(x, at(floors, i))).filter((_, f) => heard[f]));
    const marks = levelMarks.map((q) => pick(list, q));
    const center = mean(marks);
    return marks.map((m) => m - center);
  });
  const falls = tracks.map((t, i) => {
    const floor = at(floors, i);
    const list: number[] = [];
    for (let f = fallFrames; f < frames; f++) if (at(t, f - fallFrames) > floor + 15) list.push(Math.max(at(t, f), floor) - at(t, f - fallFrames));
    return fallMarks.map((q) => pick(sorted(list), q));
  });
  const [left, right] = sound;
  const block = Math.round(rate * 0.2);
  const punches: number[] = [];
  let peak = 0;
  for (let start = 0; start + block <= left.length; start += block) {
    let power = 0;
    let high = 0;
    for (let i = start; i < start + block; i++) {
      const l = Math.abs(left[i] as number);
      const r = Math.abs(right[i] as number);
      power += (l * l + r * r) / 2;
      high = Math.max(high, l, r);
    }
    peak = Math.max(peak, high);
    const level = toDb(power / block);
    if (level > top - 25) punches.push(toDb(high * high) - level);
  }
  const punchy = sorted(punches);
  const loudest = sorted(whole.filter((_, f) => heard[f])).slice(Math.floor(active * 0.3));
  return {
    loud: toDb(mean(loudest.map((x) => 10 ** (x / 10)))),
    peak,
    tone,
    width: used.map(([from, to]) => Math.max(-30, Math.min(6, toDb(sum(sides, from, to)) - toDb(sum(middle, from, to))))),
    levels,
    falls,
    punch: [0.25, 0.5, 0.85].map((q) => pick(punchy, q)),
    tracks,
  };
}

export function usableBands({ tone }: Pick<Sound, "tone">) {
  const top = Math.max(...tone);
  let last = tone.length;
  while (last > 10 && at(tone, last - 1) < top - 58) last--;
  return last;
}

function smooth(track: Float32Array, reach = 1) {
  return Float32Array.from(track, (_, i) => {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, i - reach); k <= Math.min(track.length - 1, i + reach); k++, count++) sum += at(track, k);
    return sum / count;
  });
}

export function follow(a: Sound, b: Sound) {
  const parts = a.tracks.map((track, i) => {
    const other = b.tracks[i];
    if (!other) return 0;
    const [x, y] = [smooth(track), smooth(other)];
    const top = Math.max(...x) - 50;
    const [cx, cy] = [x, y].map((t) => mean(t.map((v) => Math.max(v, top)))) as [number, number];
    let sum = 0;
    const n = Math.min(x.length, y.length);
    for (let f = 0; f < n; f++) sum += Math.min(15, Math.abs(Math.max(at(x, f), top) - cx - (Math.max(at(y, f), top + cy - cx) - cy)));
    return n ? sum / n : 0;
  });
  return mean(parts);
}

const gap = (a: number[][], b: number[][]) => mean(a.map((row, i) => mean(row.map((x, k) => Math.abs(x - (b[i]?.[k] ?? x))))));

export const toneGap = (a: Sound, b: Sound) => {
  const shift = mean(a.tone) - mean(b.tone);
  return a.tone.map((x, i) => x - at(b.tone, i) - shift);
};

export type Gaps = { tone: number; width: number; levels: number; falls: number; punch: number };

export function gaps(want: Sound, got: Sound): Gaps {
  return {
    tone: mean(toneGap(want, got).map(Math.abs)),
    width: mean(want.width.map((w, i) => Math.abs(w - at(got.width, i)))),
    levels: gap(want.levels, got.levels),
    falls: gap(want.falls, got.falls),
    punch: gap([want.punch], [got.punch]),
  };
}
