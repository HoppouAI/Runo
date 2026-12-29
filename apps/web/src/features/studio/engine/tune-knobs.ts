import type { StudioDoc, StudioTrack, StudioTune } from "@runo/shared";
import { automationAt, clamp, knobScale, scaleNotes } from "../model";
import { tuneStyle } from "./tune-styles";

export type TuneKnob = "amount" | "harmony" | "humanize" | "flex" | "natural" | "throat" | "transpose" | "detune" | "rate" | "depth";
export type TuneTurn = Record<TuneKnob | "aim", number>;
export type TuneCurve = { step: number; turns: Partial<Record<keyof TuneTurn, number[]>> };
export type KnobInfo = { key: TuneKnob; label: string; hint: string; min: number; max: number; value: number; step: number; unit: string; shown: number };

const share = (key: TuneKnob, label: string, hint: string, value = 0): KnobInfo => ({ key, label, hint, min: 0, max: 1, value, step: 0.01, unit: "%", shown: 100 });

export const tuneKnobs: KnobInfo[] = [
  share("amount", "Strength", "How fast notes get pulled into tune.", 0.7),
  share("humanize", "Humanize", "Lets go a little on long notes, so they sound sung and not frozen."),
  share("flex", "Flex", "Only pulls when you are already close to a note, and leaves slides and bends alone."),
  { key: "natural", label: "Natural Vibrato", hint: "Brings back your own vibrato, or takes out what is left of it.", min: -1, max: 1, value: 0, step: 0.01, unit: "%", shown: 100 },
  { key: "throat", label: "Throat", hint: "A longer or shorter throat on the same notes.", min: -12, max: 12, value: 0, step: 0.5, unit: "st", shown: 1 },
  { key: "transpose", label: "Transpose", hint: "Moves the tuned voice up or down.", min: -24, max: 24, value: 0, step: 1, unit: "st", shown: 1 },
  { key: "detune", label: "Detune", hint: "Tunes to a song that is a bit sharp or flat.", min: -100, max: 100, value: 0, step: 1, unit: "cents", shown: 1 },
  share("harmony", "Harmony Mix", "How loud the extra voices of the style are.", 1),
  { key: "rate", label: "Vibrato Rate", hint: "How fast the added vibrato moves.", min: 0.1, max: 12, value: 5.5, step: 0.1, unit: "Hz", shown: 1 },
  { key: "depth", label: "Vibrato Depth", hint: "How far the added vibrato moves the pitch.", min: 0, max: 200, value: 30, step: 1, unit: "cents", shown: 1 },
];

const byKey = new Map<string, KnobInfo>(tuneKnobs.map((k) => [k.key, k]));
export const tuneLane = (key: TuneKnob) => `tune:${key}`;
export const isTuneLane = (lane: string) => lane.startsWith("tune:");
export const tuneKnobOf = (lane: string) => (isTuneLane(lane) ? byKey.get(lane.slice(5)) : undefined);
export const knobInfo = (key: TuneKnob) => byKey.get(key) as KnobInfo;

export function formatKnob({ unit, shown, step, min }: KnobInfo, value: number) {
  const text = (value * shown).toFixed(unit === "%" || step >= 1 ? 0 : 1);
  const sign = min < 0 && value > 0 ? "+" : "";
  return unit === "%" ? `${sign}${text}%` : `${sign}${text} ${unit}`;
}

const moves = (track: StudioTrack, key: TuneKnob) => !!track.automation[tuneLane(key)]?.length;

export function tuneAt(track: StudioTrack, key: TuneKnob, beat: number) {
  const info = knobInfo(key);
  return clamp(automationAt(track.automation[tuneLane(key)] ?? [], beat, track.tune[key], knobScale(info)), info.min, info.max);
}

const guideOf = ({ tune, id }: StudioTrack, doc: StudioDoc) => (tune.follow && tune.follow !== id ? doc.tracks.find((t) => t.id === tune.follow) : undefined);
export const followsNotes = (track: StudioTrack) => track.tune.follow !== "";

function aimAt(guide: StudioTrack | undefined, beat: number) {
  let mask = 0;
  for (const region of guide?.regions ?? []) {
    if (region.kind !== "midi" || beat < region.start || beat >= region.start + region.length) continue;
    const at = region.offset + (region.loop ? (beat - region.start) % region.loop : beat - region.start);
    for (const note of region.notes) if (note.start <= at && note.start + note.length > at) mask |= 1 << note.pitch % 12;
  }
  return mask;
}

export function tuneTurn(track: StudioTrack, doc: StudioDoc, beat: number): TuneTurn {
  const values = Object.fromEntries(tuneKnobs.map(({ key }) => [key, tuneAt(track, key, beat)])) as Record<TuneKnob, number>;
  return { ...values, aim: aimAt(guideOf(track, doc), beat) };
}

export function tuneCurve(track: StudioTrack, doc: StudioDoc, beatOf: (seconds: number) => number, seconds: number): TuneCurve | undefined {
  const step = 0.02;
  const guide = guideOf(track, doc);
  const sample = (read: (beat: number) => number) => Array.from({ length: Math.ceil(seconds / step) + 1 }, (_, i) => read(beatOf(i * step)));
  const turns: TuneCurve["turns"] = {};
  for (const { key } of tuneKnobs) if (moves(track, key)) turns[key] = sample((beat) => tuneAt(track, key, beat));
  if (guide) turns.aim = sample((beat) => aimAt(guide, beat));
  return Object.keys(turns).length > 0 ? { step, turns } : undefined;
}

const looksAhead = (track: StudioTrack) => track.tune.steady || track.tune.natural !== 0 || moves(track, "natural");
const extraOf = (track: StudioTrack) => (looksAhead(track) ? 0.08 : 0);

export const tuneLatency = (track: StudioTrack, live: boolean, sampleRate: number) => (live || track.tune.algorithm === "live" ? 0 : (Math.ceil(((0.081 + extraOf(track)) * sampleRate) / 16) * 16) / sampleRate);

export function tuneNotes(tune: StudioTune, doc: Pick<StudioDoc, "key" | "scale">) {
  if (tune.custom) return { root: tune.key, notes: tune.custom };
  const root = tune.useProjectKey ? (doc.key ?? 0) : tune.key;
  const allowed = scaleNotes(root, tune.useProjectKey ? (doc.key === null ? "chromatic" : doc.scale) : tune.scale);
  return { root, notes: Array.from({ length: 12 }, (_, n) => allowed.has(n)) };
}

export function tuneOptions(track: StudioTrack, doc: StudioDoc, live: boolean) {
  const { tune } = track;
  const style = tuneStyle(tune.style);
  const knobs = Object.fromEntries(tuneKnobs.map(({ key }) => [key, tune[key]]));
  const { wave, onset, rise, vary, swell, open } = tune;
  return {
    ...tuneNotes(tune, doc),
    voices: style.voices,
    tone: style.tone,
    algorithm: live ? "live" : tune.algorithm,
    knobs,
    bypass: tune.custom ? tune.bypass : null,
    steady: tune.steady,
    grains: tune.throat !== 0 || moves(track, "throat") || (wave !== "none" && open > 0),
    range: tune.range,
    picky: tune.picky,
    vibrato: { wave, onset, rise, vary, swell, open },
    extra: extraOf(track),
  };
}
