import { z } from "zod";
import { fontSound, idField, museSounds, StudioPad, studioNoteNames, type StudioDoc, type StudioEffect, type StudioHost, type StudioPattern, type StudioRegion, type StudioSource, type StudioTrack, type StudioTune } from "@runo/shared";
import { drumKits } from "../engine/drums";
import { effectDef, effectDefs, newEffect, presetEffects } from "../engine/effects";
import type { FxParam } from "../engine/fx-core";
import { effectPresets } from "../engine/fx-presets";
import { instruments } from "../engine/instruments";
import { tuneStyles } from "../engine/tune-styles";
import { withPitch, withSpeed } from "../edits";
import { newRegion, newTrack, secondsPerBeat } from "../model";
import { clipRoom, turned, type Lengths } from "./clip-math";
import { alike, beatField, fail, keyField, keyOfText, noteText, parseNotes, parseSteps, patternName, pitchOf, stepCount, stepFields, stepHelp, type StepLines } from "./spec";

const dbField = z.number().min(-80).max(24);
export const levelField = z.number().min(-60).max(6);
const settingsField = z.record(z.string(), z.union([z.number(), z.string()])).describe("Setting names and values from studio_catalog");

export const EffectSpec = z.strictObject({ type: z.string().max(60).describe("Effect type from studio_catalog"), settings: settingsField.optional(), on: z.boolean().optional() });
export type EffectSpec = z.infer<typeof EffectSpec>;

export const TuneSpec = z.strictObject({
  on: z.boolean().default(true),
  style: z.string().max(40).optional().describe("From studio_catalog, classic is one clean tuned voice"),
  strength: z.number().min(0).max(1).optional().describe("1 is hard and robotic, 0.3 is gentle"),
  key: keyField.optional().describe('A key like "A minor", or "project" to follow the project'),
  notes: z.array(z.string().max(4)).max(12).optional().describe('Only these notes, like ["C", "Eb", "G"]'),
  algorithm: z.enum(["clean", "natural", "live"]).optional(),
  harmony: z.number().min(0).max(1).optional().describe("How loud the extra voices of the style are"),
  humanize: z.number().min(0).max(1).optional().describe("Loosens long notes so they sound sung"),
  flex: z.number().min(0).max(1).optional().describe("Only tunes what is already close to a note, slides stay"),
  natural_vibrato: z.number().min(-1).max(1).optional().describe("Above 0 brings the singer's own vibrato back, below 0 removes it"),
  throat: z.number().min(-12).max(12).optional().describe("Deeper or smaller voice in semitones, same notes"),
  transpose: z.number().min(-24).max(24).optional().describe("Semitones"),
  detune_cents: z.number().min(-100).max(100).optional().describe("For songs that are not at 440 Hz"),
  voice: z.enum(["any", "soprano", "alto", "low", "instrument", "bass"]).optional(),
  tracking: z.number().min(0).max(1).optional().describe("0 relaxed for breathy singing, 1 choosy, normal 0.5"),
  ignore_vibrato: z.boolean().optional().describe("Do not let a wide vibrato jump to the next note"),
  leave_alone: z.array(z.string().max(4)).max(12).optional().describe('With notes: which of them are not corrected, like ["Eb"]'),
  vibrato: z
    .strictObject({ shape: z.enum(["none", "sine", "triangle", "saw", "square"]).default("sine"), rate_hz: z.number().min(0.1).max(12).optional(), depth_cents: z.number().min(0).max(200).optional(), delay_seconds: z.number().min(0).max(2).optional(), fade_in_seconds: z.number().min(0).max(2).optional(), variation: z.number().min(0).max(1).optional(), loudness: z.number().min(0).max(1).optional(), formant: z.number().min(0).max(1).optional() })
    .optional()
    .describe("Adds vibrato to held notes"),
});

function tuneExtras(tune: StudioTune, spec: z.infer<typeof TuneSpec>): Partial<StudioTune> {
  const { vibrato: v } = spec;
  return {
    humanize: spec.humanize ?? tune.humanize,
    flex: spec.flex ?? tune.flex,
    natural: spec.natural_vibrato ?? tune.natural,
    throat: spec.throat ?? tune.throat,
    transpose: spec.transpose ?? tune.transpose,
    detune: spec.detune_cents ?? tune.detune,
    range: spec.voice ?? tune.range,
    picky: spec.tracking ?? tune.picky,
    steady: spec.ignore_vibrato ?? tune.steady,
    ...(v ? { wave: v.shape, rate: v.rate_hz ?? tune.rate, depth: v.depth_cents ?? tune.depth, onset: v.delay_seconds ?? tune.onset, rise: v.fade_in_seconds ?? tune.rise, vary: v.variation ?? tune.vary, swell: v.loudness ?? tune.swell, open: v.formant ?? tune.open } : {}),
  };
}

export const ClipSpec = z.strictObject({
  name: z.string().max(200).optional(),
  start: beatField("Where it starts on the timeline, in beats").default(0),
  length: z.number().min(0.0625).max(100_000).optional().describe("Beats. Leave out to fit what is inside"),
  notes: noteText.optional(),
  pattern: patternName.optional().describe("Drum tracks: which pattern plays"),
  song: idField("Audio tracks: a library song to use as the sound").optional(),
  sound: idField("Audio tracks: a Studio sound id, from another clip or upload_link").optional(),
  skip_seconds: z.number().min(0).max(100_000).optional().describe("Audio: start this far into the sound"),
  loop_every: z.number().min(0.0625).max(100_000).optional().describe("Repeat the first this many beats until length is filled"),
  gain_db: dbField.optional(),
  fade_in: beatField("Beats").optional(),
  fade_out: beatField("Beats").optional(),
  pitch: z.number().min(-24).max(24).optional().describe("Audio: semitones"),
  speed: z.number().min(0.25).max(4).optional().describe("Audio: 1.5 is half again as fast, the pitch stays"),
  reversed: z.boolean().optional(),
});
export type ClipSpec = z.infer<typeof ClipSpec>;

export const PatternSpec = z.strictObject({ name: patternName, bars: z.number().int().min(1).max(4).default(1), ...stepFields }).describe(stepHelp);
export const PadSpec = z.strictObject({
  pad: z.number().int().min(1).max(16),
  song: idField("Library song to load").optional(),
  sound: idField("Studio sound to load").optional(),
  name: z.string().max(200).optional(),
  start: z.number().min(0).max(1).optional().describe("Part of the sound to play from, 0 to 1"),
  end: z.number().min(0).max(1).optional(),
  gain_db: dbField.optional(),
  pitch: z.number().min(-24).max(24).optional(),
  one_shot: z.boolean().optional(),
});

export const mixFields = {
  volume_db: levelField.optional().describe("0 is unchanged, -60 is silent"),
  pan: z.number().min(-1).max(1).optional().describe("-1 left, 1 right"),
  reverb: z.number().min(0).max(1).optional().describe("How much goes to the shared reverb"),
  mute: z.boolean().optional(),
  solo: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  instrument: z.string().max(60).optional().describe("Instrument id or name for instrument tracks, a grand piano when left out. Kit id for drum tracks"),
  swing: z.number().min(0).max(1).optional().describe("Drum tracks"),
  sampler_mode: z.enum(["pads", "keys"]).optional().describe("pads: C2 and up play pads 1 to 16. keys: pad 1 is played across the keyboard, C4 is its own pitch"),
  pitch_correction: TuneSpec.optional().describe("Audio tracks"),
  effect_preset: z.string().max(80).optional().describe("Replaces the effects with a preset from studio_catalog"),
  effects_blend: z.number().min(0).max(1).optional().describe("How much of the effects is heard next to the plain sound, 1 is only the effects"),
};

export const TrackSpec = z.strictObject({
  type: z.enum(["audio", "instrument", "drums", "sampler"]),
  name: z.string().min(1).max(200),
  ...mixFields,
  effects: z.array(EffectSpec).max(24).optional(),
  patterns: z.array(PatternSpec).max(8).optional(),
  pads: z.array(PadSpec).max(16).optional(),
  clips: z.array(ClipSpec).max(500).optional(),
});
export type TrackSpec = z.infer<typeof TrackSpec>;
type MixSpec = Pick<TrackSpec, keyof typeof mixFields>;

export type Sounds = { lengths: Lengths; of: (from: { song?: string; sound?: string }) => StudioSource | null };

export async function gatherSounds(host: StudioHost, wanted: { song?: string; sound?: string }[], doc?: StudioDoc): Promise<Sounds> {
  const found = new Map<string, StudioSource>();
  for (const { song, sound } of wanted) {
    if (song && !found.has(song)) found.set(song, await host.song(song));
    if (sound && !found.has(sound)) found.set(sound, await host.asset(sound));
  }
  const lengths: Lengths = new Map([...found.values()].map((s) => [s.id, s.seconds]));
  const used = new Set((doc?.tracks ?? []).flatMap((t) => t.regions.flatMap((r) => (r.assetId ? [r.assetId] : []))));
  for (const id of used) if (!lengths.has(id)) await host.asset(id).then((s) => lengths.set(id, s.seconds), () => undefined);
  return { lengths, of: ({ song, sound }) => found.get(song ?? sound ?? "") ?? null };
}

function valueFor(param: FxParam, value: number | string, effect: string) {
  if (param.options) {
    const at = typeof value === "string" ? param.options.findIndex((o) => alike(o, value)) : value;
    return Number.isInteger(at) && at >= 0 && at < param.options.length ? at : fail(`${effect} ${param.key} is one of: ${param.options.join(", ")}`);
  }
  const number = Number(value);
  return Number.isFinite(number) && number >= param.min && number <= param.max ? number : fail(`${effect} ${param.key} goes from ${param.min} to ${param.max}${param.unit ? ` ${param.unit}` : ""}`);
}

export function effectParam(type: string, name: string) {
  const def = effectDef(type);
  return def?.params.find((p) => p.key === name || alike(p.label, name)) ?? fail(`${def?.name ?? type} has no setting "${name}", it has: ${def?.params.map((p) => p.key).join(", ") ?? "none"}`);
}

export const effectSettings = (type: string, settings: Record<string, number | string>) => Object.fromEntries(Object.entries(settings).map(([name, value]) => {
  const param = effectParam(type, name);
  return [param.key, valueFor(param, value, effectDef(type)?.name ?? type)];
}));

export const paramValue = (type: string, name: string, value: number | string) => valueFor(effectParam(type, name), value, effectDef(type)?.name ?? type);

export function makeEffect({ type, settings = {}, on = true }: EffectSpec): StudioEffect {
  const def = effectDefs.find((d) => d.type === type) ?? effectDefs.find((d) => alike(d.name, type)) ?? fail(`There is no effect "${type}", look at studio_catalog`);
  return { ...newEffect(def.type, effectSettings(def.type, settings)), on };
}

export function findPreset(name: string) {
  return effectPresets.find((p) => alike(p.name, name)) ?? fail(`There is no effect preset "${name}". There are: ${effectPresets.map((p) => p.name).join(", ")}`);
}

export function withoutEffectLanes(track: StudioTrack, ids?: Set<string>): StudioTrack["automation"] {
  return Object.fromEntries(Object.entries(track.automation).filter(([key]) => !key.startsWith("fx:") || (ids && !ids.has(key.split(":")[1] ?? ""))));
}

function soundOf(type: StudioTrack["type"], wanted: string) {
  if (type !== "instrument" && type !== "drums") return fail("Only instrument and drum tracks have an instrument");
  if (type === "instrument" && fontSound(wanted)) return wanted;
  const list: { id: string; name: string }[] = type === "drums" ? drumKits : [...museSounds, ...instruments];
  return (list.find((i) => i.id === wanted) ?? list.find((i) => alike(i.name, wanted)) ?? fail(`There is no ${type === "drums" ? "drum kit" : "instrument"} "${wanted}". ${type === "drums" ? `There are: ${list.map((i) => i.id).join(", ")}` : "Look at the instruments in studio_catalog"}`)).id;
}

function tuneWith(tune: StudioTune, spec: z.infer<typeof TuneSpec>): StudioTune {
  const style = spec.style === undefined ? tune.style : (tuneStyles.find((s) => s.id === spec.style || alike(s.name, spec.style ?? "")) ?? fail(`There is no pitch correction style "${spec.style}". There are: ${tuneStyles.map((s) => s.id).join(", ")}`)).id;
  const next: StudioTune = { ...tune, ...tuneExtras(tune, spec), on: spec.on, style, amount: spec.strength ?? tune.amount, algorithm: spec.algorithm ?? tune.algorithm, harmony: spec.harmony ?? tune.harmony };
  if (spec.key && /^\s*project/i.test(spec.key)) Object.assign(next, { useProjectKey: true, custom: null });
  else if (spec.key) {
    const { key, scale } = keyOfText(spec.key);
    Object.assign(next, { useProjectKey: false, custom: null, key: key ?? 0, scale: key === null ? "chromatic" : scale });
  }
  if (spec.notes || spec.key) next.bypass = null;
  if (spec.notes) {
    const classes = (names: string[]) => new Set(names.map((n) => pitchOf(`${n}4`) % 12));
    const allowed = classes(spec.notes);
    const alone = classes(spec.leave_alone ?? []);
    Object.assign(next, { useProjectKey: false, key: Math.min(...allowed), custom: studioNoteNames.map((_, i) => allowed.has(i)), bypass: studioNoteNames.map((_, i) => alone.has(i)) });
  }
  return next;
}

export function withMix(track: StudioTrack, spec: MixSpec): StudioTrack {
  if (spec.pitch_correction && track.type !== "audio") fail("Pitch correction only works on audio tracks");
  const next: StudioTrack = {
    ...track,
    volume: spec.volume_db ?? track.volume,
    pan: spec.pan ?? track.pan,
    reverb: spec.reverb ?? track.reverb,
    blend: spec.effects_blend ?? track.blend,
    mute: spec.mute ?? track.mute,
    solo: spec.solo ?? track.solo,
    color: spec.color ?? track.color,
    swing: spec.swing ?? track.swing,
    samplerMode: spec.sampler_mode ?? track.samplerMode,
    instrument: spec.instrument === undefined ? track.instrument : soundOf(track.type, spec.instrument),
    tune: spec.pitch_correction ? tuneWith(track.tune, spec.pitch_correction) : track.tune,
  };
  if (!spec.effect_preset) return next;
  const preset = findPreset(spec.effect_preset);
  return { ...next, effects: presetEffects(preset), presetName: preset.name, effectsOn: true, automation: withoutEffectLanes(track) };
}

export function patternOf(doc: StudioDoc, bars: number, lines: StepLines, before?: StudioPattern): StudioPattern {
  const count = stepCount(doc, bars);
  const kept = Object.fromEntries(Object.entries(before?.steps ?? {}).map(([key, steps]) => [key, Array.from({ length: count }, (_, i) => steps[i % Math.max(1, stepCount(doc, before?.bars ?? 1))] ?? 0)]));
  return { bars, steps: { ...kept, ...parseSteps(lines, count) } };
}

export function withPads(track: StudioTrack, pads: z.infer<typeof PadSpec>[], sounds: Sounds): StudioTrack {
  if (track.type !== "sampler") return fail("Only sampler tracks have pads");
  const next = Array.from({ length: 16 }, (_, i) => track.pads[i] ?? StudioPad.parse({}));
  for (const p of pads) {
    const old = next[p.pad - 1] as StudioPad;
    const loaded = p.song || p.sound ? sounds.of(p) : null;
    if (!loaded && !old.assetId) return fail(`Pad ${p.pad} is empty, give it a song or a sound first`);
    next[p.pad - 1] = { ...old, ...(loaded ? { assetId: loaded.id, name: loaded.name, start: 0, end: 1 } : {}), ...Object.fromEntries(Object.entries({ name: p.name, start: p.start, end: p.end, gain: p.gain_db, semitones: p.pitch, oneShot: p.one_shot }).filter(([, v]) => v !== undefined)) };
  }
  return { ...track, pads: next };
}

export function makeClip(doc: StudioDoc, track: StudioTrack, spec: ClipSpec, sounds: Sounds): StudioRegion {
  const { start } = spec;
  const bar = doc.beatsPerBar;
  const common = { gain: spec.gain_db ?? 0 };
  const loopOf = (length: number) => (spec.loop_every && spec.loop_every < length ? spec.loop_every : 0);
  const finish = (r: StudioRegion): StudioRegion => ({ ...r, fadeIn: Math.min(spec.fade_in ?? 0, r.length), fadeOut: Math.min(spec.fade_out ?? 0, r.length) });
  if (spec.song || spec.sound) {
    if (track.type !== "audio") return fail(`"${track.name}" is not an audio track, songs and sounds go on audio tracks or sampler pads`);
    const sound = sounds.of(spec);
    if (!sound) return fail("That sound could not be loaded");
    const spb = secondsPerBeat(doc.bpm);
    const speed = spec.speed ?? 1;
    let region = newRegion({ ...common, kind: "audio", name: (spec.name ?? sound.name).slice(0, 200), start, length: 1, assetId: sound.id, offset: spec.skip_seconds ?? 0 });
    if ((spec.skip_seconds ?? 0) >= sound.seconds) return fail(`That sound is only ${sound.seconds.toFixed(1)} seconds long`);
    region = withPitch(withSpeed(region, speed), spec.pitch ?? 0);
    const room = clipRoom(region, spb, sounds.lengths);
    const length = spec.length ?? (spec.loop_every ? spec.loop_every : room);
    region = { ...region, length: loopOf(length) ? length : Math.min(length, room), loop: loopOf(length) ? Math.min(loopOf(length), room) : 0 };
    return finish(spec.reversed ? turned(region, spb, sounds.lengths) : region);
  }
  if (track.type === "audio") return fail(`Clips on "${track.name}" need a song or a sound`);
  if (track.type === "drums" && !spec.notes) {
    const pattern = spec.pattern ?? "A";
    return finish(newRegion({ ...common, kind: "pattern", name: spec.name ?? pattern, start, length: spec.length ?? (track.patterns[pattern]?.bars ?? 1) * bar, pattern }));
  }
  if (spec.pattern) return fail("Patterns only work on drum tracks");
  const notes = parseNotes(spec.notes ?? "");
  const end = Math.max(0, ...notes.map((n) => n.start + n.length));
  const length = spec.length ?? spec.loop_every ?? Math.max(bar, Math.ceil(end / bar - 1e-6) * bar);
  return finish(newRegion({ ...common, kind: "midi", name: spec.name ?? track.name, start, length, loop: loopOf(length), notes }));
}

export function makeTrack(doc: StudioDoc, spec: TrackSpec, sounds: Sounds): StudioTrack {
  let track = withMix(newTrack(doc, spec.type, { name: spec.name }), spec);
  if (spec.effects) track = { ...track, effects: [...track.effects, ...spec.effects.map(makeEffect)].slice(0, 24) };
  if (spec.patterns && spec.type !== "drums") fail("Patterns only work on drum tracks");
  for (const { name, bars, ...lines } of spec.patterns ?? []) track = { ...track, patterns: { ...track.patterns, [name]: patternOf(doc, bars, lines) } };
  if (spec.pads) track = withPads(track, spec.pads, sounds);
  return { ...track, regions: (spec.clips ?? []).map((clip) => makeClip(doc, track, clip, sounds)) };
}

export const soundsIn = (tracks: TrackSpec[]) => tracks.flatMap((t) => [...(t.clips ?? []), ...(t.pads ?? [])]);
