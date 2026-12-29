import type { StudioEffect, StudioPoint } from "@runo/shared";
import { knobKey } from "../engine/automation";
import { effectDef, newEffect } from "../engine/effects";
import { divisions, divisionSeconds } from "../engine/fx-core";
import { clamp, uid } from "../model";

export type SourceParams = Record<string, unknown>;
export type SourcePoint = { position: number; value: number };
export type SourceEffect = { slug: string; bypass: boolean; params: SourceParams; automation: Record<string, SourcePoint[]> };

type Made = [type: string, params: Record<string, number>][];
type Match = (p: (key: string, fallback?: number) => number, raw: SourceParams, bpm: number) => Made;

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

const sliders: [number, string][] = [[100, "gainAt100Hz"], [200, "gainAt200Hz"], [400, "gainAt400Hz"], [800, "gainAt800Hz"], [1600, "gainAt1600Hz"], [3200, "gainAt3200Hz"], [6400, "gainAt6400Hz"]];

function sliderCurve(p: Parameters<Match>[0], hz: number) {
  const at = Math.log2(hz / 100);
  const low = clamp(Math.floor(at), 0, sliders.length - 1);
  const high = Math.min(sliders.length - 1, low + 1);
  const gain = (i: number) => p(sliders[i]?.[1] ?? "");
  const outside = at < 0 ? -at : Math.max(0, at - (sliders.length - 1));
  const inside = clamp(at - low, 0, 1);
  return (gain(low) * (1 - inside) + gain(high) * inside) * (1 - Math.min(1, outside) * 0.7);
}

const filterModes = ["lowpass", "highpass", "bandpass", "notch", "peaking", "lowshelf", "highshelf"];
const wetShare = (wet: number, dry: number) => clamp((wet / (dry > 0 ? dry : 1)) * 100, 0, 100);
const standardMakeup = (threshold: number, ratio: number) => 0.6 * Math.max(0, -threshold) * (1 - 1 / Math.max(1, ratio));
const plusLevel =(level: number): Made => (Math.abs(level) > 0.05 ? [["gain", { gain: level }]] : []);

const matches: Record<string, Match> = {
  expgate: (p) => [["gate", { threshold: p("threshold", -45), attack: p("attack", 0.003) * 1000, release: p("release", 0.15) * 1000 }]],
  simplestudioreverb: (p) => [["reverb", { size: p("size", 4) * 10, tone: p("color", 6) * 10, mix: p("mix", 3) * 10 }]],
  threebandeq: (p) => [["eq3", { low: p("lowGain"), mid: p("midGain"), high: p("highGain"), sweep: p("midFreq", 1000) }]],
  bossge7: (p) => [["graphic", { ...Object.fromEntries([60, 150, 400, 1000, 2500, 6000, 12000].map((hz) => [`b${hz}`, sliderCurve(p, hz)])), level: p("level") }]],
  la2acompr: (p, raw) => [["compressor", { threshold: -8 - p("threshold") * 0.4, ratio: raw.mode === "limit" ? 12 : 3.5, attack: 10, release: 200, knee: 12, makeup: p("makeupGain") }]],
  compressor: (p) => [["compressor", { threshold: p("threshold", -22), ratio: p("ratio", 4), attack: p("attack", 0.01) * 1000, release: p("release", 0.14) * 1000, knee: p("knee", 6), makeup: p("makeupGain", standardMakeup(p("threshold", -22), p("ratio", 4))) }]],
  backcompr: (p) => [["compressor", { threshold: p("threshold", -22), ratio: p("ratio", 4), attack: p("attack", 0.01) * 1000, release: p("release", 0.14) * 1000, knee: p("knee", 6), makeup: p("makeupGain") }]],
  tapesimulator: (p) => [["warmth", { amount: p("drive", 4) * 10 }], ...plusLevel(p("level"))],
  filter: (p, raw) => [["filter", { mode: Math.max(0, filterModes.indexOf(String(raw.filterType).toLowerCase())), cutoff: p("frequency", 2000), resonance: p("q", 1), gain: p("gain") }]],
  deesser: (p) => [["deess", { threshold: p("threshold", -34), frequency: p("frequency", 5800) }]],
  ddelayplus: (p, raw, bpm) => [["delay", { ...echoTime(raw.delayUnitSelection === "delayTimeBeats" ? noteSeconds(raw.delayTimeBeats, bpm) : p("delayTimeMsec", 0.35), bpm), feedback: p("feedback") * 100, tone: p("lpf", 6000), mix: wetShare(p("wet", 0.3), p("dry", 1)) }], ...plusLevel(p("level"))],
  ddelay: (p, _raw, bpm) => [["delay", { ...echoTime(p("time", 0.35), bpm), feedback: p("regen"), tone: p("lpf", 6000), mix: wetShare(p("wet", 30), p("dry", 100)) }], ...plusLevel(p("level"))],
  delay: (p, _raw, bpm) => [["delay", { ...echoTime(p("delayTime", 0.35), bpm), feedback: p("feedback") * 100, tone: p("cutoff", 6000), mix: p("dryWetMix", 0.3) * 100 }]],
  reverb: (p, raw) => [["reverb", { size: /hall|church|cathedral|large/i.test(String(raw.irType)) ? 65 : /plate/i.test(String(raw.irType)) ? 50 : 30, mix: p("dryWetMix", 0.3) * 100 }]],
  gain: (p) => [["gain", { gain: p("gain") }]],
};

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
  [/fuzz|puff|muff|metal/, "fuzz"],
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

export type EffectResult = { effects: StudioEffect[]; automation: Record<string, StudioPoint[]>; fit: "set" | "plain" | "none" };

export function matchEffect(source: SourceEffect, bpm: number, toBeat: (seconds: number) => number): EffectResult {
  const slug = plain(source.slug);
  const match = matches[slug];
  if (!match) {
    const type = kinds.find(([word]) => word.test(slug))?.[1];
    return { effects: type ? [{ ...newEffect(type), on: !source.bypass }] : [], automation: {}, fit: type ? "plain" : "none" };
  }
  const make = (params: SourceParams) =>
    match((key, fallback = 0) => (typeof params[key] === "number" && Number.isFinite(params[key]) ? params[key] : fallback), params, bpm).map(([type, values]) => ({ type, params: bounded(type, values) }));
  const effects = make(source.params).map(({ type, params }) => ({ ...newEffect(type, params), on: !source.bypass }));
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
  return { effects, automation, fit: "set" };
}
