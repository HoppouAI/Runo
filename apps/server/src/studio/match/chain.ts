import type { StudioMatchEffect } from "@runo/shared";
import { bandCenters } from "./measure";

type Knob = { min: number; max: number; start: number; none?: number; log?: boolean };

export const eqBands = [60, 150, 400, 1000, 2500, 6000, 12000];
const eqKnob = (f: number): Knob => ({ min: -14, max: f > 8000 ? 12 : 14, start: 0 });

export const knobs = {
  cut: { min: 20, max: 320, start: 60, none: 20, log: true },
  ...(Object.fromEntries(eqBands.map((f) => [`b${f}`, eqKnob(f)])) as Record<`b${number}`, Knob>),
  threshold: { min: -30, max: 6, start: -10 },
  ratio: { min: 1, max: 14, start: 3, none: 1, log: true },
  attack: { min: 0.5, max: 80, start: 8, log: true },
  release: { min: 30, max: 900, start: 140, log: true },
  deess: { min: 0, max: 100, start: 0 },
  bite: { min: -45, max: -10, start: -30 },
  warmth: { min: 0, max: 90, start: 0 },
  double: { min: 0, max: 100, start: 0 },
  spread: { min: 10, max: 100, start: 60 },
  width: { min: 0, max: 200, start: 100, none: 100 },
  echo: { min: 0, max: 70, start: 0 },
  echoTime: { min: 60, max: 1000, start: 300, log: true },
  echoBack: { min: 0, max: 70, start: 20 },
  echoTone: { min: 800, max: 14000, start: 5000, log: true },
  plate: { min: 0, max: 80, start: 0 },
  decay: { min: 0.4, max: 5, start: 1.6, log: true },
  plateTone: { min: 20, max: 100, start: 70 },
  pre: { min: 0, max: 120, start: 20 },
  push: { min: 0, max: 14, start: 0 },
} satisfies Record<string, Knob>;

export type KnobName = keyof typeof knobs | `b${number}`;
export type Settings = Record<string, number>;
export const names = Object.keys(knobs) as KnobName[];
const knobOf = (name: string) => (knobs as Record<string, Knob>)[name] as Knob;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const fromUnit = (name: string, x: number) => {
  const { min, max, log } = knobOf(name);
  const t = Math.max(0, Math.min(1, x));
  return log ? min * (max / min) ** t : lerp(min, max, t);
};
export const toUnit = (name: string, value: number) => {
  const { min, max, log } = knobOf(name);
  const v = Math.max(min, Math.min(max, value));
  return log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
};
export const plain = (): Settings => Object.fromEntries(names.map((n) => [n, knobOf(n).start]));

export const stages = {
  eq: ["cut", ...eqBands.map((f) => `b${f}`)],
  compressor: ["ratio", "threshold", "attack", "release"],
  deess: ["deess", "bite"],
  warmth: ["warmth"],
  double: ["double", "spread"],
  width: ["width"],
  echo: ["echo", "echoTime", "echoBack", "echoTone"],
  plate: ["plate", "decay", "plateTone", "pre"],
  push: ["push"],
};
export type Stage = keyof typeof stages;
const off: Record<Stage, Settings> = {
  eq: Object.fromEntries([["cut", 20], ...eqBands.map((f) => [`b${f}`, 0])]),
  compressor: { ratio: 1 },
  deess: { deess: 0 },
  warmth: { warmth: 0 },
  double: { double: 0 },
  width: { width: 100 },
  echo: { echo: 0 },
  plate: { plate: 0 },
  push: { push: 0 },
};
export const without = (settings: Settings, stage: Stage) => ({ ...settings, ...off[stage] });
export const uses = (settings: Settings, stage: Stage) => Object.entries(off[stage]).some(([k, v]) => Math.abs((settings[k] ?? v) - v) > (k === "ratio" ? 0.08 : k === "cut" ? 6 : k.startsWith("b") ? 0.6 : 2));

const round = (x: number, by = 10) => Math.round(x * by) / by;

export type Setting = { loud: number; bpm: number; level?: number; peaks?: boolean };
const freeEcho = 8;

export function effectsOf(settings: Settings, { loud, level = 0, peaks = false }: Setting, everything = false): StudioMatchEffect[] {
  const s = (name: string) => settings[name] as number;
  const on = (stage: Stage) => everything || uses(settings, stage);
  const list: StudioMatchEffect[] = [];
  const add = (type: string, params: Record<string, number>, rest: Record<string, number>) => list.push({ type, params, rest });
  const flat = Object.fromEntries(eqBands.map((f) => [`b${f}`, 0]));
  if (everything || s("cut") > 26) add("eq3", { cut: Math.round(s("cut")) }, { cut: 20 });
  if (everything || eqBands.some((f) => Math.abs(s(`b${f}`)) > 0.6)) add("graphic", Object.fromEntries(eqBands.map((f) => [`b${f}`, round(s(`b${f}`))])), flat);
  if (on("deess")) add("deess", { amount: Math.round(s("deess")), threshold: round(s("bite")), frequency: 5800 }, { amount: 0 });
  if (on("compressor")) {
    const threshold = Math.max(-60, Math.min(-1, loud + s("threshold")));
    const ratio = s("ratio");
    add("compressor", { threshold: round(threshold), ratio: round(ratio), attack: round(s("attack")), release: Math.round(s("release")), knee: 6, makeup: round(Math.min(24, Math.max(0, loud - threshold) * (1 - 1 / ratio) * 0.7)), mix: 100, feel: 0 }, { ratio: 1, makeup: 0 });
  }
  if (on("warmth")) add("warmth", { amount: Math.round(s("warmth")) }, { amount: 0 });
  if (on("double")) add("doubler", { spread: Math.round(s("spread")), amount: Math.round(s("double")) }, { amount: 0 });
  if (on("width")) add("width", { width: Math.round(s("width")) }, { width: 100 });
  if (on("echo")) add("delay", { time: freeEcho, free: Math.round(s("echoTime")), feedback: Math.round(s("echoBack")), tone: Math.round(s("echoTone")), mix: Math.round(s("echo")) }, { mix: 0 });
  if (on("plate")) add("plate", { decay: round(s("decay")), tone: Math.round(s("plateTone")), pre: Math.round(s("pre")), mix: Math.round(s("plate")) }, { mix: 0 });
  if (on("push")) add("limiter", { drive: round(s("push")), ceiling: -1, release: 80 }, { drive: 0 });
  if (Math.abs(level) >= 0.5) add("gain", { gain: round(Math.max(-36, Math.min(24, level))), phase: 0 }, { gain: 0 });
  if (peaks) add("limiter", { drive: 0, ceiling: -1.5, release: 80 }, {});
  return list;
}

const bell = (f: number, center: number) => {
  const w = (f / center - center / f) * 1.1;
  return 1 / (1 + w * w);
};
const shelf = (f: number, corner: number, high: boolean) => 1 / (1 + (high ? corner / f : f / corner) ** 2.4);
export const reach = (band: number, f: number) => (band === 0 ? shelf(f, 60, false) : band === eqBands.length - 1 ? shelf(f, 12000, true) : bell(f, eqBands[band] as number));

export function fitEq(want: number[], hold = 0.6) {
  const n = eqBands.length;
  const rows = want.map((_, i) => [...eqBands.map((_, b) => reach(b, bandCenters[i] as number)), 1]);
  const a = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => rows.reduce((sum, r) => sum + (r[i] as number) * (r[j] as number), i === j && i < n ? hold : 0)));
  const y = Array.from({ length: n + 1 }, (_, i) => rows.reduce((sum, r, k) => sum + (r[i] as number) * (want[k] as number), 0));
  for (let i = 0; i <= n; i++) {
    const row = a[i] as number[];
    const lead = row[i] as number;
    for (let j = i + 1; j <= n; j++) {
      const other = a[j] as number[];
      const by = (other[i] as number) / lead;
      for (let k = i; k <= n; k++) other[k] = (other[k] as number) - by * (row[k] as number);
      y[j] = (y[j] as number) - by * (y[i] as number);
    }
  }
  const x = Array.from({ length: n + 1 }, () => 0);
  for (let i = n; i >= 0; i--) {
    let left = y[i] as number;
    for (let k = i + 1; k <= n; k++) left -= ((a[i] as number[])[k] as number) * (x[k] as number);
    x[i] = left / ((a[i] as number[])[i] as number);
  }
  return x.slice(0, n);
}
