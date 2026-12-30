import { pluginBlock, type StudioEffect, type StudioPluginRun, type StudioTrack } from "@runo/shared";
import { regionEnd } from "../model";
import { knobAt, knobKey, poweredAt, powerKey } from "./automation";
import { mixInto, pluginDef, pluginSettings, rawOf, riserType, runPlugin } from "./plugins";
import { applyRiser } from "./riser";
import { regionEvents } from "./schedule";

type Clock = { frames: number; sampleRate: number; beatAt: (sample: number) => number; signal?: AbortSignal };

function requestFor(track: StudioTrack, effect: StudioEffect, { frames, beatAt }: Clock): StudioPluginRun {
  const rides: StudioPluginRun["rides"] = {};
  for (const param of pluginDef(effect.type)?.params ?? []) {
    const points = track.automation[knobKey(effect.id, param.key)];
    if (points?.length) rides[param.key] = Array.from({ length: Math.ceil(frames / pluginBlock) }, (_, i) => rawOf(param, knobAt(param, points, beatAt(i * pluginBlock), param.value)));
  }
  return { ...pluginSettings(effect), frames, rides, notes: [] };
}

export async function applyPlugin(track: StudioTrack, effect: StudioEffect, audio: AudioBuffer, clock: Clock) {
  const wet = effect.type === riserType ? await applyRiser(track, effect, audio, clock.beatAt, clock.signal) : await runPlugin(requestFor(track, effect, clock), audio, clock.signal);
  const switches = track.automation[powerKey(effect.id)];
  return switches?.length ? mixInto(audio, wet, (sample) => (poweredAt(switches, clock.beatAt(sample)) ? 1 : 0)) : wet;
}

export function playPlugin(track: StudioTrack, effect: StudioEffect, clock: Clock & { from: number; to: number; beatsPerBar: number; timeOf: (beat: number) => number }) {
  const { from, to, beatsPerBar, timeOf } = clock;
  const notes = track.regions
    .filter((r) => r.kind === "midi" && r.start < to && regionEnd(r) > from)
    .flatMap((r) => regionEvents(track, r, beatsPerBar, from, to, true))
    .map((n): StudioPluginRun["notes"][number] => [Math.max(0, timeOf(n.beat)), Math.max(0, timeOf(Math.min(to, n.beat + n.length))), Math.max(0, Math.min(127, Math.round(n.pitch))), Math.max(1, Math.min(127, Math.round(n.velocity * 127)))]);
  return runPlugin({ ...requestFor(track, effect, clock), notes }, null, clock.signal);
}

const noteSeconds = 4;
const kept = 80;
const taps = new Map<string, Promise<AudioBuffer>>();
const ready = new Map<string, AudioBuffer>();
const loudLevels = Array.from({ length: 8 }, (_, i) => (i + 1) * 16 - 1);

export function pluginNote(effect: StudioEffect, pitch: number, velocity: number) {
  const loud = Math.max(1, Math.min(127, Math.round(velocity * 8) * 16 - 1));
  const settings = pluginSettings(effect);
  const keyOf = (level: number) => JSON.stringify([settings, pitch, level]);
  const key = keyOf(loud);
  const near = loudLevels.toSorted((a, b) => Math.abs(a - loud) - Math.abs(b - loud)).flatMap((level) => ready.get(keyOf(level)) ?? [])[0];
  const hit = taps.get(key);
  if (hit) return near ?? hit;
  const made = runPlugin({ ...settings, frames: noteSeconds * 48000, rides: {}, notes: [[0, noteSeconds - 1, pitch, loud]] }, null);
  taps.set(key, made);
  made.then((sound) => taps.has(key) && ready.set(key, sound)).catch(() => taps.delete(key));
  for (const old of [...taps.keys()].slice(0, Math.max(0, taps.size - kept))) {
    taps.delete(old);
    ready.delete(old);
  }
  return near ?? made;
}
