import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { StudioMatchTune, StudioScale } from "@runo/shared";
import { config } from "../../config";
import { rate, type Stereo } from "./measure";

type Reading = { step: number; notes: Float32Array; level: Float32Array };
type Span = { from: number; to: number };
export type Sung = { step: number; notes: Float32Array; spans: Span[]; lean: number; tight: number };
type Key = { key: number; scale: StudioScale };
type Ears = {
  readVoice: (mono: Float32Array, sampleRate: number) => Reading;
  findNotes: (reading: Reading) => { start: number; end: number }[];
};
type Keys = { keyOf: (notes: Float64Array) => (Key & { score: number }) | null };

const shortest = 0.12;
const settle = 0.04;
const fewest = 6;
const enough = 2;
const sure = 0.92;
const loose = 0.36;
const closeBy = 0.03;
const stepsPerRead = 16;
const web = (file: string) => import(pathToFileURL(resolve(config.root, "apps/web/src/features/studio", file)).href);
const at = (data: ArrayLike<number>, i: number) => data[i] as number;
const wrap = (n: number) => ((n % 12) + 12) % 12;
const closeness = (cents: number) => 1 / (1 + (cents / 8) ** 2);

function leanOf(notes: Float32Array, spans: Span[]) {
  let x = 0;
  let y = 0;
  for (const { from, to } of spans) {
    for (let i = from; i < to; i++) {
      x += Math.cos(2 * Math.PI * at(notes, i));
      y += Math.sin(2 * Math.PI * at(notes, i));
    }
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}

function tightness(notes: Float32Array, spans: Span[], lean: number) {
  let sum = 0;
  let count = 0;
  for (const { from, to } of spans) {
    for (let i = from; i < to; i++) {
      const off = at(notes, i) - lean;
      sum += closeness((off - Math.round(off)) * 100);
      count++;
    }
  }
  return sum / Math.max(1, count);
}

export async function sungIn([left, right]: Stereo): Promise<Sung | null> {
  const { readVoice, findNotes } = (await web("engine/voice-read.ts")) as Ears;
  const reading = readVoice(left.map((x, i) => (x + at(right, i)) / 2), rate);
  const { step, notes } = reading;
  const spans = findNotes(reading)
    .filter((n) => n.end - n.start >= shortest)
    .map((n) => ({ from: Math.round((n.start + settle) / step), to: Math.round((n.end - settle / 2) / step) }))
    .filter(({ from, to }) => to > from && notes.subarray(from, to).every((x) => x > 0));
  const seconds = spans.reduce((sum, { from, to }) => sum + (to - from) * step, 0);
  if (spans.length < fewest || seconds < enough) return null;
  const lean = leanOf(notes, spans);
  return { step, notes, spans, lean, tight: tightness(notes, spans, lean) };
}

export function pulled({ step, notes }: Pick<Sung, "step" | "notes">, allowed: boolean[], amount: number, lean = 0) {
  const pace = 0.003 + 0.108 * (1 - amount);
  const hold = Math.exp(-step / stepsPerRead / pace);
  const lead = (0.0085 * Math.min(1, (1 - amount) * 4)) / step;
  const read = (x: number) => {
    const i = Math.floor(x);
    const a = notes[i] ?? 0;
    const b = notes[i + 1] ?? 0;
    return a && b && Math.abs(a - b) < 3 ? a + (b - a) * (x - i) : x - i < 0.5 ? a : b;
  };
  const out = new Float32Array(notes.length);
  let target: number | null = null;
  let error = 0;
  for (let k = 0; k < notes.length * stepsPerRead; k++) {
    const x = k / stepsPerRead;
    const note = read(x);
    if (!note) {
      target = null;
      continue;
    }
    const soon = read(x + lead) || note;
    const heard = (Math.abs(soon - note) < 1.5 ? soon : note) - lean;
    let best: number = target ?? Infinity;
    let reach = target === null ? Infinity : Math.abs(target - heard) - 0.44;
    for (let n = Math.floor(heard) - 6; n <= Math.floor(heard) + 7; n++) {
      if (!allowed[wrap(n)] || Math.abs(n - heard) >= reach) continue;
      reach = Math.abs(n - heard);
      best = n;
    }
    const miss = heard - best;
    error = target === null ? miss * (1 - hold) : miss + (error - miss) * hold;
    target = best;
    if (k % stepsPerRead === 0) out[x] = note - error;
  }
  return out;
}

const steps = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] } as const;
const every = Array.from({ length: 12 }, () => true);

async function sungKey({ notes, spans, lean }: Sung): Promise<{ key: Key | null; allowed: boolean[] }> {
  const { keyOf } = (await web("engine/key.ts")) as Keys;
  const heard = new Float64Array(12);
  for (const { from, to } of spans) {
    const middle = [...notes.subarray(from, to)].sort((a, b) => a - b)[(to - from) >> 1] as number;
    const n = wrap(Math.round(middle - lean));
    heard[n] = at(heard, n) + (to - from);
  }
  const found = keyOf(heard);
  if (!found || (found.scale !== "major" && found.scale !== "minor")) return { key: null, allowed: every };
  const allowed = Array.from({ length: 12 }, (_, n) => (steps[found.scale as "major" | "minor"] as readonly number[]).includes(wrap(n - found.key)));
  const inside = heard.reduce((sum, x, n) => sum + (allowed[n] ? x : 0), 0) / heard.reduce((sum, x) => sum + x, 0);
  return inside >= sure ? { key: { key: found.key, scale: found.scale }, allowed } : { key: null, allowed: every };
}

export async function tuningLike(reference: Sung, own: Sung, notes: boolean[] | null, together: boolean): Promise<StudioMatchTune> {
  const heard = { reference: reference.tight, before: own.tight };
  if (reference.tight < loose) return { use: "loose", amount: 0, detune: 0, key: null, ...heard, after: own.tight };
  if (own.tight > reference.tight - closeBy) return { use: "same", amount: 0, detune: 0, key: null, ...heard, after: own.tight };
  const { key, allowed } = notes ? { key: null, allowed: notes } : await sungKey(own);
  const lean = together && Math.abs(reference.lean) >= 0.08 ? Math.round(reference.lean * 100) / 100 : 0;
  const tightAt = (amount: number) => tightness(pulled(own, allowed, amount, lean), own.spans, lean);
  let [low, high] = [0, 1];
  for (let i = 0; i < 7; i++) {
    const middle = (low + high) / 2;
    if (tightAt(middle) < reference.tight) low = middle;
    else high = middle;
  }
  const amount = Math.round(high * 100) / 100;
  return { use: "tune", amount, detune: Math.round(lean * 100), key, ...heard, after: tightAt(amount) };
}
