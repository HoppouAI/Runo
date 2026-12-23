import type { StudioEffect, StudioTrackType } from "@runo/shared";
import { uid } from "../model";
import type { FxCategory, FxDef, FxParam } from "./fx-core";
import { spaceFx } from "./fx-space";
import { toneFx } from "./fx-tone";

const order: FxCategory[] = ["One Knob", "Clean Up", "Dynamics", "EQ", "Amp and Distortion", "Delay", "Reverb", "Modulation", "Pitch", "Rhythmic", "Utility"];
export const effectDefs: FxDef[] = [...toneFx, ...spaceFx].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
export const effectCategories = order;

const byType = new Map(effectDefs.map((d) => [d.type, d]));
export const effectDef = (type: string) => byType.get(type);

export function newEffect(type: string, params: Record<string, number> = {}): StudioEffect {
  const def = effectDef(type);
  return { id: uid(), type, on: true, collapsed: false, params: { ...Object.fromEntries((def?.params ?? []).map((p) => [p.key, p.value])), ...params } };
}

export function effectValues(effect: StudioEffect) {
  const def = effectDef(effect.type);
  return Object.fromEntries((def?.params ?? []).map((p) => [p.key, effect.params[p.key] ?? p.value]));
}

export function formatParam(param: FxParam, value: number) {
  if (param.options) return param.options[Math.round(value)] ?? "";
  if (param.unit === "Hz") return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)} kHz` : `${value < 10 ? value.toFixed(2) : Math.round(value)} Hz`;
  if (param.unit === "dB") return `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;
  if (param.unit === "ms") return `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`;
  if (param.unit === "%") return `${Math.round(value)}%`;
  if (param.unit === "st") return `${value > 0 ? "+" : ""}${Math.round(value)} st`;
  if (param.unit === ":1") return `${value.toFixed(1)}:1`;
  if (param.unit === "s") return `${value.toFixed(1)} s`;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export type FxPreset = { name: string; blurb: string; category: "Vocals" | "Guitar and Bass" | "Keys and Synths" | "Drums" | "Creative"; effects: [string, Record<string, number>?][]; reverb?: number };

export const effectPresets: FxPreset[] = [
  { name: "Clear Lead", blurb: "Clean, bright and up front.", category: "Vocals", effects: [["gate", { threshold: -52 }], ["eq3", { cut: 90, low: -1.5, mid: -2, sweep: 380, high: 2.5 }], ["compressor", { threshold: -24, ratio: 3.5, attack: 6, release: 120, makeup: 5 }], ["deess"], ["plate", { mix: 14, decay: 1.4 }]] },
  { name: "Rap Upfront", blurb: "Dry, tight and loud.", category: "Vocals", effects: [["gate", { threshold: -48 }], ["eq3", { cut: 100, low: -2, mid: 2.5, sweep: 3200, high: 2 }], ["compressor", { threshold: -28, ratio: 6, attack: 3, release: 80, makeup: 8 }], ["deess", { amount: 75 }], ["warmth", { amount: 30 }], ["slap", { amount: 10 }]] },
  { name: "Big Chorus", blurb: "Doubled and wide.", category: "Vocals", effects: [["eq3", { cut: 120, high: 3 }], ["compressor", { threshold: -26, ratio: 4, makeup: 6 }], ["deess"], ["doubler", { amount: 60, spread: 80 }], ["reverb", { size: 45, mix: 24, tone: 70 }]] },
  { name: "Soft and Close", blurb: "Quiet and intimate.", category: "Vocals", effects: [["eq3", { cut: 70, low: 1.5, high: 3.5 }], ["even", { amount: 65 }], ["deess", { amount: 70 }], ["plate", { mix: 18, decay: 2.2, tone: 55 }]] },
  { name: "Dreamy", blurb: "Floating in a long shimmer.", category: "Vocals", effects: [["eq3", { cut: 140, high: 2 }], ["even"], ["chorus", { mix: 22, depth: 30 }], ["pingpong", { mix: 22, feedback: 35 }], ["shimmer", { mix: 32, size: 60 }]] },
  { name: "Phone Call", blurb: "Small, thin and crunchy.", category: "Vocals", effects: [["filter", { mode: 2, cutoff: 1500, resonance: 0.6 }], ["drive", { drive: 45, tone: 3400, level: -2 }]] },
  { name: "Old Radio", blurb: "Warm, narrow and worn.", category: "Vocals", effects: [["eq3", { cut: 260, high: -9, mid: 4, sweep: 1400 }], ["crush", { bits: 10, rate: 55, mix: 45 }], ["warmth", { amount: 80 }], ["width", { width: 0 }]] },
  { name: "Monster", blurb: "An octave down and mean.", category: "Vocals", effects: [["pitch", { semitones: -7, mix: 100 }], ["drive", { drive: 30, level: -5 }], ["reverb", { size: 55, mix: 25, tone: 35 }]] },
  { name: "Sparkling Clean", blurb: "Glassy electric guitar.", category: "Guitar and Bass", effects: [["compressor", { threshold: -24, ratio: 3, makeup: 4 }], ["amp", { model: 0, gain: 30, treble: 3 }], ["chorus", { mix: 30 }], ["reverb", { mix: 22 }]] },
  { name: "Bar Band Crunch", blurb: "Edge of breakup.", category: "Guitar and Bass", effects: [["amp", { model: 1, gain: 50, middle: 2 }], ["roomy", { amount: 25 }]] },
  { name: "Solo Lead", blurb: "Singing sustain with an echo.", category: "Guitar and Bass", effects: [["amp", { model: 2, gain: 65, middle: 4 }], ["delay", { time: 4, feedback: 30, mix: 24 }], ["reverb", { mix: 18 }]] },
  { name: "Heavy Rhythm", blurb: "Tight and scooped.", category: "Guitar and Bass", effects: [["gate", { threshold: -44, release: 60 }], ["amp", { model: 3, gain: 70, bass: 3, treble: 2 }]] },
  { name: "Solid Bass", blurb: "Even and full.", category: "Guitar and Bass", effects: [["compressor", { threshold: -26, ratio: 5, attack: 18, makeup: 6 }], ["weight", { amount: 45 }], ["warmth", { amount: 35 }]] },
  { name: "Fuzz Bass", blurb: "Huge and buzzing.", category: "Guitar and Bass", effects: [["octaver", { down: 40, up: 0 }], ["fuzz", { fuzz: 55, tone: 2600 }], ["limiter", { drive: 3 }]] },
  { name: "Wide Keys", blurb: "Gentle movement and space.", category: "Keys and Synths", effects: [["chorus", { depth: 35, mix: 35 }], ["width", { width: 145 }], ["reverb", { mix: 24 }]] },
  { name: "Pumping Pad", blurb: "Ducks with the beat.", category: "Keys and Synths", effects: [["filter", { mode: 0, cutoff: 5200 }], ["pumper", { depth: 80 }], ["reverb", { size: 60, mix: 30 }]] },
  { name: "Sweeping Synth", blurb: "Opens and closes over a bar.", category: "Keys and Synths", effects: [["autofilter", { depth: 70, cutoff: 1100 }], ["pingpong", { mix: 24 }]] },
  { name: "Lofi Keys", blurb: "Wobbly and soft.", category: "Keys and Synths", effects: [["vibrato", { depth: 22, speed: 1.1 }], ["warmth", { amount: 70 }], ["filter", { mode: 0, cutoff: 3400 }], ["roomy", { amount: 25 }]] },
  { name: "Punchy Drums", blurb: "More hit, more energy.", category: "Drums", effects: [["snap", { amount: 60 }], ["eq3", { low: 2, mid: -2, sweep: 420, high: 2 }], ["limiter", { drive: 3 }]] },
  { name: "Smashed Room", blurb: "Loud, crushed and roomy.", category: "Drums", effects: [["compressor", { threshold: -34, ratio: 12, attack: 2, release: 70, makeup: 10, mix: 60 }], ["roomy", { amount: 55 }]] },
  { name: "Dusty Tape", blurb: "Dark and crunchy.", category: "Drums", effects: [["crush", { bits: 11, rate: 60, mix: 60 }], ["warmth", { amount: 85 }], ["filter", { mode: 0, cutoff: 7500 }]] },
  { name: "Chopped Up", blurb: "Turns anything into a rhythm.", category: "Creative", effects: [["chopper", { pattern: 2 }], ["pingpong", { mix: 25 }]] },
  { name: "Underwater", blurb: "Muffled and swirling.", category: "Creative", effects: [["filter", { mode: 0, cutoff: 620, resonance: 2 }], ["chorus", { depth: 80, speed: 0.4 }], ["reverb", { size: 65, mix: 35, tone: 25 }]] },
  { name: "Broken Console", blurb: "Crunchy game sound.", category: "Creative", effects: [["crush", { bits: 4, rate: 22 }], ["tremolo", { time: 0, depth: 40 }]] },
];

export const startingEffects = (type: StudioTrackType | "guitar" | "bass"): StudioEffect[] => {
  const name = type === "guitar" ? "Sparkling Clean" : type === "bass" ? "Solid Bass" : "";
  return presetEffects(effectPresets.find((p) => p.name === name));
};

export const presetEffects = (preset: FxPreset | undefined) => (preset?.effects ?? []).map(([type, params]) => newEffect(type, params));

export type TuneVoice = { gain: number; semitones?: number; steps?: number; detune?: number; pan?: number };
export type TuneStyle = { id: string; name: string; blurb: string; group: "Everyday" | "Stacked" | "Characters"; voices: TuneVoice[]; amount?: number };

export const tuneStyles: TuneStyle[] = [
  { id: "classic", name: "Classic", blurb: "One voice, pulled into tune.", group: "Everyday", voices: [{ gain: 1 }] },
  { id: "double", name: "Double", blurb: "A second take behind you.", group: "Everyday", voices: [{ gain: 0.85 }, { gain: 0.4, detune: 14, pan: -0.7 }, { gain: 0.4, detune: -14, pan: 0.7 }] },
  { id: "third", name: "Third Above", blurb: "Harmony that follows the key.", group: "Stacked", voices: [{ gain: 0.85 }, { gain: 0.45, steps: 2, pan: 0.35 }] },
  { id: "duet", name: "Low Duet", blurb: "Harmony a third below.", group: "Stacked", voices: [{ gain: 0.85 }, { gain: 0.45, steps: -2, pan: -0.35 }] },
  { id: "stack", name: "Full Stack", blurb: "Thirds, fifths and an octave.", group: "Stacked", voices: [{ gain: 0.7 }, { gain: 0.36, steps: 2, pan: -0.6 }, { gain: 0.32, steps: 4, pan: 0.6 }, { gain: 0.26, semitones: -12 }] },
  { id: "octaves", name: "Octaves", blurb: "Above and below at once.", group: "Stacked", voices: [{ gain: 0.75 }, { gain: 0.4, semitones: -12 }, { gain: 0.24, semitones: 12 }] },
  { id: "deep", name: "Deep", blurb: "An octave down.", group: "Characters", voices: [{ gain: 1, semitones: -12 }] },
  { id: "tiny", name: "Tiny", blurb: "Small and high.", group: "Characters", voices: [{ gain: 1, semitones: 12 }] },
  { id: "android", name: "Android", blurb: "Flat, doubled and robotic.", group: "Characters", voices: [{ gain: 0.7 }, { gain: 0.5, semitones: -12 }, { gain: 0.35, detune: 25, pan: 0.5 }] },
];

export const tuneStyle = (id: string) => tuneStyles.find((s) => s.id === id) ?? (tuneStyles[0] as TuneStyle);
