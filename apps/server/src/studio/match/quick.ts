import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runStep, StepBase, stepQuantum, type ProcessorClass } from "@runo/shared";
import { config } from "../../config";
import { eqBands } from "./chain";
import { convolve, forgetRooms, roomOf, type Room } from "./fft";
import { rate, type Stereo } from "./measure";

type Effect = { type: string; params: Record<string, number> };
type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };
type Shape = "lowpass" | "highpass" | "peaking" | "lowshelf" | "highshelf";

const at = (data: ArrayLike<number>, i: number) => data[i] as number;
const gainOf = (db: number) => 10 ** (db / 20);
const piece = 256;

function biquad(shape: Shape, hz: number, q = 0.707, db = 0): Biquad {
  const w = (2 * Math.PI * Math.min(hz, rate / 2 - 100)) / rate;
  const [c, s] = [Math.cos(w), Math.sin(w)];
  const a = 10 ** (db / 40);
  const make = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number) => ({ b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 });
  if (shape === "lowpass" || shape === "highpass") {
    const alpha = s / (2 * gainOf(q));
    const edge = shape === "lowpass" ? 1 - c : 1 + c;
    return make(edge / 2, shape === "lowpass" ? edge : -edge, edge / 2, 1 + alpha, -2 * c, 1 - alpha);
  }
  if (shape === "peaking") {
    const alpha = s / (2 * q);
    return make(1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a);
  }
  const k = s * Math.SQRT2 * Math.sqrt(a);
  const d = shape === "lowshelf" ? 1 : -1;
  return make(a * (a + 1 - d * (a - 1) * c + k), 2 * d * a * (a - 1 - d * (a + 1) * c), a * (a + 1 - d * (a - 1) * c - k), a + 1 + d * (a - 1) * c + k, -2 * d * (a - 1 + d * (a + 1) * c), a + 1 + d * (a - 1) * c - k);
}

const block = 1024;
const quiet = (x: number) => (Math.abs(x) < 1e-20 ? 0 : x);

function filterBlock(left: Float32Array, right: Float32Array, from: number, to: number, { b0, b1, b2, a1, a2 }: Biquad, kept: Float64Array, spot: number) {
  let l1 = at(kept, spot);
  let l2 = at(kept, spot + 1);
  let r1 = at(kept, spot + 2);
  let r2 = at(kept, spot + 3);
  for (let i = from; i < to; i++) {
    const l = left[i] as number;
    const r = right[i] as number;
    const outL = b0 * l + l1;
    const outR = b0 * r + r1;
    l1 = b1 * l + l2 - a1 * outL;
    r1 = b1 * r + r2 - a1 * outR;
    l2 = b2 * l - a2 * outL;
    r2 = b2 * r - a2 * outR;
    left[i] = outL;
    right[i] = outR;
  }
  kept[spot] = quiet(l1);
  kept[spot + 1] = quiet(l2);
  kept[spot + 2] = quiet(r1);
  kept[spot + 3] = quiet(r2);
}

function filter([left, right]: Stereo, ...shapes: Biquad[]) {
  const kept = new Float64Array(shapes.length * 4);
  for (let from = 0; from < left.length; from += block) {
    const to = Math.min(left.length, from + block);
    for (let i = 0; i < shapes.length; i++) filterBlock(left, right, from, to, shapes[i] as Biquad, kept, i * 4);
  }
}

const steep = [0.5062, 0.5612, 0.7071, 1.1013, 3.1962].map((q) => 20 * Math.log10(q));
export function lowPass(sound: Stereo, hz: number, to = sound.map((d) => new Float32Array(d.length)) as Stereo): Stereo {
  to.forEach((data, c) => data.set(sound[c] as Float32Array));
  filter(to, ...steep.map((q) => biquad("lowpass", hz, q)));
  return to;
}

const tanhZero = 320;
const tanhs = Float64Array.from({ length: tanhZero * 2 + 1 }, (_, i) => Math.tanh((i - tanhZero) / 16));
function curve(data: Float32Array, push: number, level: number) {
  for (let i = 0; i < data.length; i++) {
    const x = Math.max(-19.9, Math.min(19.9, (data[i] as number) * push));
    const k = (x * 16 + tanhZero + 0.5) | 0;
    const f = x - (k - tanhZero) / 16;
    const s = f * f;
    const small = f * (1 + s * (-1 / 3 + s * (2 / 15 + s * (-17 / 315 + s * (62 / 2835)))));
    const near = tanhs[k] as number;
    data[i] = ((near + small) / (1 + near * small)) * level;
  }
}

const buffers = new Map<string, Stereo>();
export function lend(name: string, length: number): Stereo {
  const known = buffers.get(name);
  if (known?.[0].length === length) return known;
  const fresh: Stereo = [new Float32Array(length), new Float32Array(length)];
  buffers.set(name, fresh);
  return fresh;
}

const made = new Map<string, ProcessorClass>();
function step(sound: Stereo, name: string, values: Record<string, number>): Stereo {
  if (!made.size) {
    const code = readFileSync(resolve(config.root, "apps/web/src/features/studio/engine/worklets.js"), "utf8");
    const start = new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", "currentFrame", "currentTime", code) as (...args: unknown[]) => void;
    start(StepBase, (name: string, kind: ProcessorClass) => made.set(name, kind), rate, 0, 0);
  }
  const length = sound[0].length;
  const first = lend("first", length);
  const to = sound === first ? lend("second", length) : first;
  runStep(made, { name, values }, sound, to);
  return to;
}

let noise = new Float64Array(0);
function noiseFor(count: number) {
  if (noise.length < count) {
    let seed = 22222;
    noise = Float64Array.from({ length: Math.max(count, rate * 15) }, () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    });
  }
  return noise;
}

const rooms = new Map<string, Room>();
function plateRoom(seconds: number, tone: number) {
  const length = Math.max(0.1, Math.round(seconds * 10) / 10);
  const bright = Math.round(tone * 20) / 20;
  const key = `${length}:${bright}`;
  const hit = rooms.get(key);
  if (hit) return hit;
  const frames = Math.round(length * rate);
  const random = noiseFor(frames * 3);
  const sides = [1, 2].map((turn) => {
    const from = turn * frames;
    const data = new Float32Array(frames);
    const fall = Math.exp((-3 * Math.LN10) / frames);
    let low = 0;
    let energy = 0;
    for (let start = 0; start < frames; start += piece) {
      const until = Math.min(frames, start + piece);
      let loud = Math.exp((-3 * Math.LN10 * start) / frames);
      for (let i = start; i < until; i++) {
        const left = 1 - i / frames;
        low += (0.04 + bright * 0.9 * left * Math.sqrt(left)) * (at(random, from + i) - low);
        const x = low * Math.min(1, i / (rate * 0.004)) * loud;
        loud *= fall;
        data[i] = x;
        energy += x * x;
      }
    }
    gain(data, 1 / Math.sqrt(energy));
    return data;
  }) as Stereo;
  if (rooms.size > 40) {
    rooms.clear();
    forgetRooms();
  }
  const room = roomOf(...sides);
  rooms.set(key, room);
  return room;
}

function plate([left, right]: Stereo, { decay, tone, pre, mix }: Record<string, number>) {
  const late = Math.round(((pre ?? 0) / 1000) * rate);
  const wet = lend("wet", left.length);
  convolve([left, right], plateRoom(decay ?? 1, (tone ?? 50) / 100), wet);
  filter(wet, biquad("highpass", 160));
  const amount = (mix ?? 0) / 100;
  const [wetL, wetR] = wet;
  for (let i = late; i < left.length; i++) {
    left[i] = at(left, i) + amount * at(wetL, i - late);
    right[i] = at(right, i) + amount * at(wetR, i - late);
  }
}

function delay([left, right]: Stereo, { free, feedback, tone, mix }: Record<string, number>) {
  const wait = Math.max(1, Math.round(((free ?? 300) / 1000) * rate));
  const [low, high] = [biquad("lowpass", tone ?? 6000), biquad("highpass", 120)];
  const back = ((feedback ?? 0) / 100) * 0.95;
  const amount = (mix ?? 0) / 100;
  const loop = new Float32Array(wait);
  let ax1 = 0;
  let ax2 = 0;
  let ay1 = 0;
  let ay2 = 0;
  let by1 = 0;
  let by2 = 0;
  let spot = 0;
  for (let i = 0; i < left.length; i++) {
    const echo = at(loop, spot);
    const l = at(left, i);
    const r = at(right, i);
    left[i] = l + amount * echo;
    right[i] = r + amount * echo;
    const x = (l + r) / 2 + back * echo;
    const y = low.b0 * x + low.b1 * ax1 + low.b2 * ax2 - low.a1 * ay1 - low.a2 * ay2;
    const z = high.b0 * y + high.b1 * ay1 + high.b2 * ay2 - high.a1 * by1 - high.a2 * by2;
    ax2 = ax1;
    ax1 = x;
    ay2 = ay1;
    ay1 = y;
    by2 = by1;
    by1 = Math.abs(z) < 1e-20 ? 0 : z;
    loop[spot] = z;
    spot = spot + 1 === wait ? 0 : spot + 1;
  }
}

function doubled(data: Float32Array, mono: Float32Array, send: number, depth: number, base: number, phase: number, speed: number) {
  const turn = (2 * Math.PI * speed) / rate;
  const late = base * rate;
  const stepC = Math.cos(turn);
  const stepS = Math.sin(turn);
  for (let start = 0; start < data.length; start += piece) {
    const angle = turn * start + 2 * Math.PI * speed * 0.7 + phase;
    let s = Math.sin(angle);
    let c = Math.cos(angle);
    const until = Math.min(data.length, start + piece);
    for (let i = start; i < until; i++) {
      const from = i - late - depth * s;
      const next = s * stepC + c * stepS;
      c = c * stepC - s * stepS;
      s = next;
      if (from < 0) continue;
      const k = Math.floor(from);
      const part = from - k;
      data[i] = at(data, i) + send * (at(mono, k) * (1 - part) + at(mono, k + 1) * part);
    }
  }
}

function doubler([left, right]: Stereo, { spread, amount }: Record<string, number>) {
  const [mono] = lend("mono", left.length + 1);
  for (let i = 0; i < left.length; i++) mono[i] = (at(left, i) + at(right, i)) / 2;
  const send = ((amount ?? 0) / 100) * 0.9;
  const depth = ((spread ?? 0) / 100) * 0.003 * rate;
  doubled(left, mono, send, depth, 0.021, 0, 0.37);
  doubled(right, mono, send, depth, 0.029, 2.1, 0.58);
}

function warmth(sound: Stereo, amount: number) {
  const push = Math.max(0.001, (1 + amount * 3.6) * Math.min(1, amount / 0.15));
  const level = (1 + amount * 0.5) / push;
  for (const data of sound) curve(data, push, level);
  filter(sound, biquad("highshelf", 9000, 0.707, -amount * 4), biquad("peaking", 95, 0.8, amount * 3));
}

function width([left, right]: Stereo, amount: number) {
  const near = (1 + amount) / 2;
  const other = (1 - amount) / 2;
  for (let i = 0; i < left.length; i++) {
    const l = at(left, i);
    const r = at(right, i);
    left[i] = l * near + r * other;
    right[i] = r * near + l * other;
  }
}

function gain(data: Float32Array, by: number) {
  for (let i = 0; i < data.length; i++) data[i] = at(data, i) * by;
}

const p = (effect: Effect, key: string) => effect.params[key] ?? 0;

export function quick(source: Stereo, effects: Effect[]): Stereo {
  const length = source[0].length;
  let sound = lend("first", Math.ceil(length / stepQuantum) * stepQuantum);
  sound.forEach((data, c) => {
    data.set(source[c] as Float32Array);
    data.fill(0, length);
  });
  for (const effect of effects) {
    const { type, params } = effect;
    if (type === "filter") {
      const shape = p(effect, "mode") === 1 ? "highpass" : "lowpass";
      filter(sound, biquad(shape, p(effect, "cutoff"), p(effect, "resonance")), biquad(shape, p(effect, "cutoff"), 0.6));
    } else if (type === "eq3") filter(sound, biquad("highpass", p(effect, "cut")));
    else if (type === "graphic") filter(sound, ...eqBands.map((f, i) => biquad(i === 0 ? "lowshelf" : i === eqBands.length - 1 ? "highshelf" : "peaking", f, 1.1, p(effect, `b${f}`))));
    else if (type === "deess") sound = step(sound, "runo-deess", { amount: p(effect, "amount") / 100, threshold: p(effect, "threshold"), frequency: p(effect, "frequency") });
    else if (type === "compressor") sound = step(sound, "runo-dynamics", { glide: p(effect, "feel"), threshold: p(effect, "threshold"), ratio: p(effect, "ratio"), attack: p(effect, "attack") / 1000, release: p(effect, "release") / 1000, knee: p(effect, "knee"), makeup: p(effect, "makeup"), mix: p(effect, "mix") / 100 });
    else if (type === "limiter") sound = step(sound, "runo-limiter", { drive: p(effect, "drive"), ceiling: p(effect, "ceiling"), release: p(effect, "release") / 1000 });
    else if (type === "warmth") warmth(sound, p(effect, "amount") / 100);
    else if (type === "doubler") doubler(sound, params);
    else if (type === "width") width(sound, p(effect, "width") / 100);
    else if (type === "delay") delay(sound, params);
    else if (type === "plate") plate(sound, params);
    else if (type === "gain") for (const data of sound) gain(data, gainOf(p(effect, "gain")));
    else throw new Error(`${type} can't be tried`);
  }
  return [sound[0].subarray(0, length), sound[1].subarray(0, length)];
}
