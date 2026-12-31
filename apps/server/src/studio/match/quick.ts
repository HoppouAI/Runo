import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runSteps, StepBase, type ProcessorClass, type StepJob } from "@runo/shared";
import { config } from "../../config";
import { eqBands } from "./chain";
import { convolve, roomOf, type Room } from "./fft";
import { rate, type Stereo } from "./measure";

type Effect = { type: string; params: Record<string, number> };
type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };
type Shape = "lowpass" | "highpass" | "peaking" | "lowshelf" | "highshelf";

const at = (data: ArrayLike<number>, i: number) => data[i] as number;
const gainOf = (db: number) => 10 ** (db / 20);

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

function filter(data: Float32Array, { b0, b1, b2, a1, a2 }: Biquad) {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i++) {
    const x = at(data, i);
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    data[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = Math.abs(y) < 1e-20 ? 0 : y;
  }
}
const both = (sound: Stereo, change: (data: Float32Array) => void) => {
  change(sound[0]);
  change(sound[1]);
  return sound;
};
const copy = ([left, right]: Stereo): Stereo => [left.slice(), right.slice()];

const made = new Map<string, ProcessorClass>();
function steps(sound: Stereo, list: StepJob["steps"]): Stereo {
  if (!made.size) {
    const code = readFileSync(resolve(config.root, "apps/web/src/features/studio/engine/worklets.js"), "utf8");
    const start = new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", "currentFrame", "currentTime", code) as (...args: unknown[]) => void;
    start(StepBase, (name: string, kind: ProcessorClass) => made.set(name, kind), rate, 0, 0);
  }
  const done = runSteps(made, { steps: list, left: sound[0], right: sound[1] });
  if ("error" in done) throw new Error(done.error);
  return [done.left, done.right];
}

const rooms = new Map<string, Room>();
function plateRoom(seconds: number, tone: number) {
  const length = Math.max(0.1, Math.round(seconds * 10) / 10);
  const bright = Math.round(tone * 20) / 20;
  const key = `${length}:${bright}`;
  const hit = rooms.get(key);
  if (hit) return hit;
  const frames = Math.round(length * rate);
  let seed = 22222;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  for (let i = 0; i < frames; i++) random();
  const sides = [0, 1].map(() => {
    const data = new Float32Array(frames);
    let low = 0;
    let energy = 0;
    for (let i = 0; i < frames; i++) {
      const t = i / frames;
      low += (0.04 + bright * 0.9 * (1 - t) * Math.sqrt(1 - t)) * (random() - low);
      const x = low * Math.min(1, i / (rate * 0.004)) * Math.exp(-3 * t * Math.LN10);
      data[i] = x;
      energy += x * x;
    }
    const scale = 1 / Math.sqrt(energy);
    return data.map((x) => x * scale);
  }) as Stereo;
  const room = roomOf(...sides);
  if (rooms.size > 80) rooms.clear();
  rooms.set(key, room);
  return room;
}

function plate(sound: Stereo, { decay, tone, pre, mix }: Record<string, number>): Stereo {
  const late = Math.round(((pre ?? 0) / 1000) * rate);
  const cut = biquad("highpass", 160);
  const wet = both(convolve(sound, plateRoom(decay ?? 1, (tone ?? 50) / 100)), (d) => filter(d, cut));
  const amount = (mix ?? 0) / 100;
  const add = (dry: Float32Array, room: Float32Array) => {
    for (let i = late; i < dry.length; i++) dry[i] = at(dry, i) + amount * at(room, i - late);
  };
  add(sound[0], wet[0]);
  add(sound[1], wet[1]);
  return sound;
}

function delay(sound: Stereo, { free, feedback, tone, mix }: Record<string, number>): Stereo {
  const [left, right] = sound;
  const wait = Math.max(1, Math.round(((free ?? 300) / 1000) * rate));
  const [low, high] = [biquad("lowpass", tone ?? 6000), biquad("highpass", 120)];
  const back = ((feedback ?? 0) / 100) * 0.95;
  const line = new Float32Array(left.length);
  const loop = new Float32Array(left.length);
  let [ax1, ax2, ay1, ay2, by1, by2] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < left.length; i++) {
    const echo = i >= wait ? at(loop, i - wait) : 0;
    line[i] = echo;
    const x = (at(left, i) + at(right, i)) / 2 + back * echo;
    const y = low.b0 * x + low.b1 * ax1 + low.b2 * ax2 - low.a1 * ay1 - low.a2 * ay2;
    const z = high.b0 * y + high.b1 * ay1 + high.b2 * ay2 - high.a1 * by1 - high.a2 * by2;
    ax2 = ax1;
    ax1 = x;
    ay2 = ay1;
    ay1 = y;
    by2 = by1;
    by1 = Math.abs(z) < 1e-20 ? 0 : z;
    loop[i] = z;
  }
  const amount = (mix ?? 0) / 100;
  return both(sound, (d) => {
    for (let i = 0; i < d.length; i++) d[i] = at(d, i) + amount * at(line, i);
  });
}

function doubler(sound: Stereo, { spread, amount }: Record<string, number>): Stereo {
  const mono = sound[0].map((l, i) => (l + at(sound[1], i)) / 2);
  const send = ((amount ?? 0) / 100) * 0.9;
  const depth = ((spread ?? 0) / 100) * 0.003 * rate;
  ([[0.021, 0, 0.37], [0.029, 2.1, 0.58]] as const).forEach(([base, phase, speed], c) => {
    const data = sound[c] as Float32Array;
    const turn = (2 * Math.PI * speed) / rate;
    for (let i = 0; i < data.length; i++) {
      const from = i - base * rate - depth * Math.sin(turn * i + 2 * Math.PI * speed * 0.7 + phase);
      if (from < 0) continue;
      const k = Math.floor(from);
      const part = from - k;
      data[i] = at(data, i) + send * (at(mono, k) * (1 - part) + (mono[k + 1] ?? 0) * part);
    }
  });
  return sound;
}

function warmth(sound: Stereo, amount: number): Stereo {
  const push = Math.max(0.001, (1 + amount * 3.6) * Math.min(1, amount / 0.15));
  const [top, bump] = [biquad("highshelf", 9000, 0.707, -amount * 4), biquad("peaking", 95, 0.8, amount * 3)];
  const level = 1 + amount * 0.5;
  return both(sound, (d) => {
    for (let i = 0; i < d.length; i++) d[i] = (Math.tanh(at(d, i) * push) / push) * level;
    filter(d, top);
    filter(d, bump);
  });
}

const p = (effect: Effect, key: string) => effect.params[key] ?? 0;

export function quick(source: Stereo, effects: Effect[]): Stereo {
  let sound = copy(source);
  for (const effect of effects) {
    const { type, params } = effect;
    if (type === "eq3") {
      const cut = biquad("highpass", p(effect, "cut"));
      both(sound, (d) => filter(d, cut));
    } else if (type === "graphic") {
      const shapes = eqBands.map((f, i) => biquad(i === 0 ? "lowshelf" : i === eqBands.length - 1 ? "highshelf" : "peaking", f, 1.1, p(effect, `b${f}`)));
      both(sound, (d) => shapes.forEach((s) => filter(d, s)));
    } else if (type === "deess") sound = steps(sound, [{ name: "runo-deess", values: { amount: p(effect, "amount") / 100, threshold: p(effect, "threshold"), frequency: p(effect, "frequency") } }]);
    else if (type === "compressor") sound = steps(sound, [{ name: "runo-dynamics", values: { glide: p(effect, "feel"), threshold: p(effect, "threshold"), ratio: p(effect, "ratio"), attack: p(effect, "attack") / 1000, release: p(effect, "release") / 1000, knee: p(effect, "knee"), makeup: p(effect, "makeup"), mix: p(effect, "mix") / 100 } }]);
    else if (type === "limiter") sound = steps(sound, [{ name: "runo-limiter", values: { drive: p(effect, "drive"), ceiling: p(effect, "ceiling"), release: p(effect, "release") / 1000 } }]);
    else if (type === "warmth") warmth(sound, p(effect, "amount") / 100);
    else if (type === "doubler") doubler(sound, params);
    else if (type === "width") {
      const w = p(effect, "width") / 100;
      for (let i = 0; i < sound[0].length; i++) {
        const [l, r] = [at(sound[0], i), at(sound[1], i)];
        sound[0][i] = (l * (1 + w) + r * (1 - w)) / 2;
        sound[1][i] = (r * (1 + w) + l * (1 - w)) / 2;
      }
    } else if (type === "delay") delay(sound, params);
    else if (type === "plate") plate(sound, params);
    else if (type === "gain") both(sound, (d) => d.forEach((x, i) => (d[i] = x * gainOf(p(effect, "gain")))));
    else throw new Error(`${type} can't be tried`);
  }
  return sound;
}
