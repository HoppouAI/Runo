import type { StudioEffect, StudioPoint } from "@runo/shared";
import { knobKey } from "../engine/automation";
import { effectDef, newEffect } from "../engine/effects";
import { divisions, divisionSeconds } from "../engine/fx-core";
import { harmonyVoices, pedalBands } from "../engine/fx-rack";
import { clamp, uid } from "../model";

export type SourceParams = Record<string, unknown>;
export type SourcePoint = { position: number; value: number };
export type SourceEffect = { slug: string; bypass: boolean; params: SourceParams; automation: Record<string, SourcePoint[]> };

type Made = [type: string, params: Record<string, number>, off?: boolean][];
type Knob = (key: string, fallback?: number) => number;
type Match = (p: Knob, raw: SourceParams, bpm: number) => Made;

const noteWords: [RegExp, number][] = [[/thirtysecond/, 0.125], [/sixteenth/, 0.25], [/eighth/, 0.5], [/quarter/, 1], [/half/, 2], [/whole|bar/, 4]];
const freeTime = divisions.length;

function echoTime(seconds: number, bpm: number): Record<string, number> {
  const hit = divisions.findIndex((_, i) => Math.abs(divisionSeconds(i, bpm) / seconds - 1) < 0.02);
  return hit >= 0 ? { time: hit } : { time: freeTime, free: seconds * 1000 };
}

function noteSeconds(name: unknown, bpm: number) {
  const key = String(name).toLowerCase().replace(/[^a-z]/g, "");
  const beats = noteWords.find(([word]) => word.test(key))?.[1] ?? 1;
  return (beats * (key.includes("dot") ? 1.5 : key.includes("trip") ? 2 / 3 : 1) * 60) / bpm;
}

const filterModes = ["lowpass", "highpass", "bandpass", "notch", "peaking", "lowshelf", "highshelf"];
const plusLevel = (level: number): Made => (Math.abs(level) > 0.05 ? [["gain", { gain: level }]] : []);
const percent = (share: number) => share * 100;
const loop = (share: number) => (share / 0.95) * 100;
const echoRoom = 1.45;
const longestEcho = 2;

function leveler(p: Knob, top: number, slope: number, attack: number, release: number, knee = 24): Made {
  const push = clamp(p("threshold", 15), -10, 40);
  return [["compressor", { threshold: top - 2 * push, ratio: 1 / (1 - slope), attack: attack * 1000, release: release * 1000, knee, makeup: push * 0.3 + p("makeupGain"), feel: 1 }]];
}

function looped(p: Knob): Made {
  const hold = 1 - 1 / Math.max(1, p("ratio", 6));
  return leveler(p, -2.5 - 7.5 * hold, 0.375 + 0.035 * hold, p("attack", 0.05) * 0.06, p("release", 0.4) * 0.095, 24 - 6 * hold);
}

function shifted(p: Knob, mix: number): Made {
  const angle = (clamp(mix, 0, 1) * Math.PI) / 2;
  const [dry, wet] = [Math.cos(angle), Math.sin(angle)];
  return [["pitch", { semitones: p("shift", -5), mix: percent(wet / (dry + wet)) }], ["gain", { gain: 20 * Math.log10(dry + wet) + 0.7 * wet * wet }]];
}

const wahShapes: Record<string, [mode: number, sharp: number, level: number]> = { lpf: [0, 14, -3], hpf: [1, 14, -3.9], bpf: [2, 5, 9.7] };

function wah(p: Knob, raw: SourceParams): Made {
  const [mode, resonance, level] = wahShapes[String(raw.mode ?? "lpf")] ?? [0, 14, -3];
  const reach = p("sensitivity", 35);
  const open = raw.polarity === "negative" ? p("filter", 50) + reach * 1.8 : Math.max(0, p("filter", 50) - reach);
  return [["autofilter", { mode, resonance, cutoff: 290 * Math.pow(5.1, open / 100), depth: p("depth", 35) * 0.3, time: freeTime, rate: p("speed", 9.9) }], ["gain", { gain: level + p("outLevel") }]];
}

const fetSettings: Record<string, [threshold: number, ratio: number]> = { 4: [-9, 5.9], 8: [-8.3, 9], 12: [-7.9, 11], 20: [-7.1, 16] };

function fet(p: Knob, raw: SourceParams): Made {
  const [threshold, ratio] = fetSettings[String(raw.ratio ?? 12)] ?? [-6.3, 18];
  const gain = p("gain", 10);
  return [["compressor", { threshold: threshold - gain, ratio, attack: 0.1 + p("attack", 1.2) * 0.08, release: 45 * Math.pow(18, p("release", 5) / 10), knee: 3, makeup: gain + p("makeup"), feel: 1 }]];
}

function filterOf(p: Knob, raw: SourceParams): Made {
  const kind = String(raw.filterType ?? "lowpass").toLowerCase();
  const q = p("q", 2);
  if (kind === "allpass") return [];
  if (kind === "peaking" && q < 0.05) return [["gain", { gain: p("gain") }]];
  return [["filter", { mode: Math.max(0, filterModes.indexOf(kind)), cutoff: p("frequency", 8000), resonance: q, gain: p("gain"), slope: 0 }]];
}

function smearedEcho(p: Knob, raw: SourceParams, bpm: number): Made {
  const seconds = raw.delayUnitSelection === "delayTimeMsec" ? p("delayTimeMsec", 0.45) : noteSeconds(raw.delayTimeBeats ?? "quarterNote", bpm);
  const knobs = { ...echoTime(seconds, bpm), feedback: loop(p("feedback", 0.1) * 1.5), low: p("hpf", 50), high: p("lpf", 16000), spread: percent(p("spread", 0.5)), dry: percent(p("dry", 1)), mix: percent(p("wet", 0.5)) };
  return [["wideecho", knobs, seconds > longestEcho + 0.005], ...plusLevel(p("level"))];
}

function studioEcho(p: Knob, _raw: SourceParams, bpm: number): Made {
  const seconds = Math.max(0.01, Math.log(p("time", 1) / 0.01) / Math.log(260));
  return [["wideecho", { ...echoTime(seconds, bpm), feedback: loop(p("regen", 25) * 0.0078), low: p("hpf", 1200), high: p("lpf", 6500), spread: 0, tap: 22, dry: p("dry", 100), mix: p("wet", 20) * 0.366 * Math.pow(10, p("level") / 20) }]];
}

function filteredEcho(p: Knob, raw: SourceParams, bpm: number): Made {
  const angle = (p("dryWetMix", 0.4) * Math.PI) / 2;
  const seconds = raw.delayUnitSelection === "syncDelay" ? noteSeconds(raw.syncDelay ?? "quarterNote", bpm) : p("delayTime", 0.2);
  return [["wideecho", { ...echoTime(clamp(seconds, 0.01, 1), bpm), feedback: loop(p("feedback", 0.204)), low: 20, high: p("cutoff", 12000), spread: 0, dry: percent(Math.cos(angle)), mix: percent(Math.sin(angle) / echoRoom) }]];
}

function bouncingEcho(p: Knob, raw: SourceParams, bpm: number): Made {
  const time = (unit: unknown, name: unknown, seconds: number) => (String(unit).endsWith("Sec") ? seconds : noteSeconds(name ?? "quarterNote", bpm));
  const first = time(raw.delayUnitSelection, raw.delayTimeBeats, p("delayTimeSec", 0.7));
  const gap = time(raw.delayOffsetUnitSelection, raw.delayOffsetBeats, p("delayOffsetSec", 0.35));
  return [["crossecho", { ...echoTime(first, bpm), gap: gap * 1000, feedback: loop(p("feedback", 0.34)), tone: p("cutoff", 9000), spread: percent(p("spread", 1)), mix: percent(p("dryWetMix", 0.7)) }]];
}

function sidesOf(p: Knob, raw: SourceParams, bpm: number): Made {
  const note = String(raw.rateBeats ?? "quarterNote");
  const cycle = raw.rateUnitSelection === "rateHz" ? 2 / p("rateHz", 0.5) : note === "quarterNote" ? 1 : noteSeconds(note, bpm) * 2;
  return [["autopan", { time: echoTime(cycle, bpm).time ?? freeTime, rate: 1 / cycle, depth: percent(p("spread", 0.7)), style: 1 }]];
}

function band(kind: unknown, hz: number, gain: number, q: number): Made {
  const type = String(kind ?? "peaking").toLowerCase();
  const pass = type === "lowpass" || type === "highpass";
  if (!pass && Math.abs(gain) < 0.05 && type !== "notch" && type !== "bandpass") return [];
  return [["filter", { mode: Math.max(0, filterModes.indexOf(type)), cutoff: hz, resonance: pass ? 20 * Math.log10(q) : q, gain, slope: 0 }]];
}

function blendedRoom(share: number, size: number, level = 0): Made {
  const angle = (clamp(share, 0, 1) * Math.PI) / 2;
  const mix = Math.min(100, Math.tan(Math.min(angle, 1.57)) * 18);
  const trim = Math.max(0.38, Math.cos(angle));
  return [["reverb", { size, mix }], ["gain", { gain: 20 * Math.log10(trim) + level }]];
}

const matches: Record<string, Match> = {
  expgate: (p) => [["gate", { threshold: p("threshold", -30) * 1.1 + 0.5, attack: p("attack", 0.005) * 300, release: p("release", 0.2) * 2000, fade: 60 }]],
  simplestudioreverb: (p) => [["hall", { size: p("size", 2.5) * 10, color: p("color", 9) * 10, mix: p("mix", 5) * 10 }]],
  threebandeq: (p) => [["eq3", { low: p("lowGain"), mid: p("midGain"), high: p("highGain"), sweep: p("midFreq", 5000), width: 1.2, under: 220, over: 7000 }]],
  threebandeq2: (p) => [
    ["eq3", { mid: p("peakGain", 1), sweep: p("peakFreq", 5000), width: p("peakQ", 3), cut: p("hpfFreq", 80) }],
    ["filter", { mode: 0, cutoff: p("lpfFreq", 7000), slope: 0 }],
  ],
  bossge7: (p) => [["pedaleq", { ...Object.fromEntries(pedalBands.map((hz) => [`b${hz}`, p(`gainAt${hz}Hz`)])), level: p("level") }]],
  la2acompr: (p, raw) => (raw.mode === "limit" ? leveler(p, -6, 0.43, 0.002, 0.09) : leveler(p, -4, 0.387, 0.0015, 0.084)),
  backcompr: looped,
  compressor: (p) => [["press", { threshold: p("threshold", -17.5), ratio: p("ratio", 12.1), attack: p("attack", 0.018) * 1000, release: p("release", 0.222) * 1000, knee: p("knee", 6) }]],
  compr1176: fet,
  tapesimulator: (p) => [["tape", { drive: p("drive", 8.1), level: p("level", -1), speed: p("speed", 13), bias: p("bias", 80) }]],
  filter: filterOf,
  deesser: (p) => [["hush", { threshold: p("threshold", -19), frequency: p("frequency", 9000) }]],
  ddelayplus: smearedEcho,
  ddelayplus2: smearedEcho,
  ddelay: studioEcho,
  delay: filteredEcho,
  beatsyncdelay2: filteredEcho,
  pingpongdelay: bouncingEcho,
  reverb: (p, raw) => blendedRoom(p("dryWetMix", 0.5), /hall|church|cathedral|large/i.test(String(raw.irType)) ? 65 : /plate/i.test(String(raw.irType)) ? 50 : 30),
  gain: (p) => [["gain", { gain: p("gain") }]],
  gain2: (p) => [["gain", { gain: p("gain") }]],
  autopan: sidesOf,
  multishifter: (p) => [["harmony", { ...Object.fromEntries(harmonyVoices.map(([key]) => [key, percent(p(key, { fifthDown: 0.6, fourthUp: 0.3, octaveDown: 0.3 }[key] ?? 0))])), dry: percent(p("dry", 0.7)) }]],
  pitchshifter: (p) => shifted(p, p("mix", 1)),
  pitchshifterfc: (p) => shifted(p, 1),
  autowah: wah,
  bossvb2: (p) => [["eq3", { cut: 168, low: -13.2, under: 304, high: -6.5, over: 5935 }], ["filter", { mode: 0, cutoff: 8975, resonance: 0.3, slope: 0 }], ["vibrato", { depth: p("amount", 30), speed: p("speed", 3.17) }], ["gain", { gain: -0.6 }]],
  chorus: (p) => [["chorus", { depth: percent(p("depth", 1)), speed: p("rate", 0.46) }], ...plusLevel(-1.1)],
  phaser: (p) => [["phaser", { speed: p("rate", 0.4) }], ...plusLevel(-3.3)],
  fivebandparameq: (p, raw) => [...[1, 2, 3, 4, 5].flatMap((n) => band(raw[`p${n}Mode`], p(`p${n}Freq`, 400), p(`p${n}Gain`), p(`p${n}Q`, 0.2))), ...plusLevel(p("outLevel"))],
  parameq: (p) => [...[1, 2].flatMap((n) => band(["peaking", "lowshelf", "highshelf", "lowpass", "highpass"][p(`p${n}Mode`)], p(`p${n}Freq`, 400), p(`p${n}Gain`), p(`p${n}Q`, 0.2))), ...plusLevel(p("outputLevel"))],
  visualeq: (p, raw) => [0, 1, 2].flatMap((n) => (String(raw[`filter${n}Active`] ?? true) === "false" ? [] : band(raw[`filter${n}Type`], p(`filter${n}Freq`, 1000), p(`filter${n}Gain`), 0.17 / Math.max(0.03, p(`filter${n}Bandwidth`, 0.17))))),
  studioreverb: (p) => blendedRoom(p("mix", 50) / 100, p("size", 50), p("level")),
  reverbhybrid: (p) => blendedRoom(p("dryWetMix", 0.1), 40),
  univerb: (p) => blendedRoom(p("dryWetMix", 0.35), 50),
  springreverb: (p) => blendedRoom(p("dryWetMix", 0.15), 35),
  springreverb2: (p) => [["reverb", { size: 40, mix: p("intensity", 20) * 0.3 }]],
  vocalverb2: (p) => blendedRoom(p("dryWetMix", 0.5), 20 + p("size", 0.19) * 80, -1),
  oneknobbassy: (p) => [["weight", { amount: p("intensity") }], ...plusLevel(Math.min(1, p("intensity") / 50) * 3)],
  oneknobbrighter: (p) => [["air", { amount: p("intensity") }]],
  oneknobleveller: (p) => [["even", { amount: p("intensity") }], ...plusLevel(1.7 + p("intensity") * 0.14)],
  oneknobpunchy: (p) => [["snap", { amount: p("intensity") }], ...plusLevel(2 + p("intensity") * 0.04)],
  oneknobroom: (p) => [["roomy", { amount: p("intensity") }], ...plusLevel(p("intensity") * -0.065)],
  oneknobtoasty: (p) => [["warmth", { amount: p("intensity") }], ...plusLevel(Math.min(1, p("intensity") / 50) * 3.4)],
  oneknobdirty: (p) => [["drive", { drive: p("intensity") * 0.7, mix: Math.min(100, p("intensity") * 2) }], ...plusLevel(p("intensity") * -0.03)],
  oneknobecho: (p) => [["slap", { amount: p("intensity") * 0.5 }]],
  lofiv2: (p) => [["crush", { bits: p("bitDepth", 16), rate: percent(Math.pow(p("downsample", 4), -2 / 3)), mix: percent(p("dryWetMix", 0.7)) }]],
  tremolo: (p) => [["tremolo", { time: freeTime, rate: p("rate", 4), depth: percent(p("depth", 0.7)) }]],
  lofi: (p) => [["crush", { bits: p("bitDepth", 16), rate: percent(Math.pow(p("downsample", 13.4), -2 / 3)), mix: percent(p("dryWetMix", 0.7)) }], ...plusLevel(2.4 * p("dryWetMix", 0.7))],
};

const trims: Record<string, number> = { bigmuffpi: -7.6, cabinet: -6.7, cleanlimiter: 5.1, compander: 9.6, enhancer: -3.2, fuzzface: -4.6, genericamp: -5.7, masteringlimiter: -2.8, mxrdistortion: -8.7, rosscompr: 4, shimmer: 3.5, tubescreamer: -3.4, tubescreamer2: -6.2, vocaldoubler: -4.1, overdrive: 3.4, bitbandit: 2.5, guitarcab: 2.1, flanger: -2.5, multibandcomp2: 3, multibandcompr: -2.2, bossbd2: -8.5, procorat: -9.5, bossmt2: -1.9,ehsmallstone: 4.3, shaper: -1.6 };

const kinds: [RegExp, string][] = [
  [/shimmer/, "shimmer"],
  [/verb|room|space|hall/, "reverb"],
  [/pingpong/, "pingpong"],
  [/delay|echo/, "delay"],
  [/multiband/, "multiband"],
  [/limit/, "limiter"],
  [/shaper|transient/, "shaper"],
  [/compr|compand|1176|squeeze|leveller/, "compressor"],
  [/gater|chopper/, "chopper"],
  [/gate/, "gate"],
  [/esser/, "deess"],
  [/autofilter|wah/, "autofilter"],
  [/pumper|sidechain/, "pumper"],
  [/autopan/, "autopan"],
  [/bitcrush|bandit|crusher/, "crush"],
  [/fuzz|puff|muff|metal|bossmt/, "fuzz"],
  [/bossbd|corat/, "drive"],
  [/bossce/, "chorus"],
  [/bossvb/, "vibrato"],
  [/smallstone/, "phaser"],
  [/cab/, "cab"],
  [/amp/, "amp"],
  [/drive|driver|distort|screamer|mouse|dirty/, "drive"],
  [/tape|exciter|toasty|saturat|enhancer/, "warmth"],
  [/doubler/, "doubler"],
  [/octav/, "octaver"],
  [/chorus|dimension/, "chorus"],
  [/flang/, "flanger"],
  [/phas/, "phaser"],
  [/trem/, "tremolo"],
  [/vibrato|vibe/, "vibrato"],
  [/stereo|width|wise/, "width"],
  [/punch/, "snap"],
  [/bright/, "air"],
  [/bass/, "weight"],
];

const plain = (slug: string) => slug.toLowerCase().replace(/[^a-z0-9]/g, "");

function bounded(type: string, params: Record<string, number>) {
  const knobs = effectDef(type)?.params ?? [];
  return Object.fromEntries(Object.entries(params).flatMap(([key, value]) => knobs.filter((k) => k.key === key).map((k) => [key, clamp(value, k.min, k.max)])));
}

export type EffectResult = { effects: StudioEffect[]; automation: Record<string, StudioPoint[]>; fit: "set" | "plain" | "none"; silent?: boolean };

export function matchEffect(source: SourceEffect, bpm: number, toBeat: (seconds: number) => number): EffectResult {
  const slug = plain(source.slug);
  const match = matches[slug];
  if (!match) {
    const type = kinds.find(([word]) => word.test(slug))?.[1];
    const swapped: Made = type ? [[type, {}], ...plusLevel(trims[slug] ?? 0)] : [];
    return { effects: swapped.map(([kind, params]) => ({ ...newEffect(kind, params), on: !source.bypass })), automation: {}, fit: type ? "plain" : "none" };
  }
  const make = (params: SourceParams) =>
    match((key, fallback = 0) => (typeof params[key] === "number" && Number.isFinite(params[key]) ? params[key] : fallback), params, bpm).map(([type, values, off]) => ({ type, params: bounded(type, values), off: !!off }));
  const first = make(source.params);
  const effects = first.map(({ type, params, off }) => ({ ...newEffect(type, params), on: !source.bypass && !off }));
  const automation: Record<string, StudioPoint[]> = {};
  for (const [key, points] of Object.entries(source.automation)) {
    if (points.length === 0) continue;
    const rides = points.map((point) => ({ beat: toBeat(point.position), made: make({ ...source.params, [key]: point.value }) }));
    effects.forEach((effect, i) => {
      for (const knob of effectDef(effect.type)?.params ?? []) {
        const base = effect.params[knob.key] ?? knob.value;
        const values = rides.map(({ made }) => made.find((m, j) => j === i && m.type === effect.type)?.params[knob.key] ?? base);
        if (values.some((v) => Math.abs(v - base) > 1e-6)) automation[knobKey(effect.id, knob.key)] = values.map((value, j) => ({ id: uid(), beat: rides[j]?.beat ?? 0, value }));
      }
    });
  }
  return { effects, automation, fit: "set", silent: !source.bypass && first.some(({ off }) => off) };
}
