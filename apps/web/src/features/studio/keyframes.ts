import { useRef, useState } from "react";
import { create } from "zustand";
import type { StudioEffect, StudioPoint, StudioTrack } from "@runo/shared";
import { isPower, knobKey, poweredAt, powerKey, powerOver } from "./engine/automation";
import { cueKey, switchKey } from "./engine/cues";
import { effectDef, effectValues, formatParam, newEffect } from "./engine/effects";
import { player } from "./engine/player";
import { formatKnob, tuneKnobOf } from "./engine/tune-knobs";
import { useFrame } from "./frames";
import { faderScale, formatDb, knobScale, panScale, secondsPerBeat, uid, type PosScale } from "./model";
import { useStudio } from "./studio-store";
import { snapBeat } from "./actions";

export const maxPoints = 5000;
const close = 0.02;

export const useAutomationTargets = create<{ targets: Record<string, string>; choose: (trackId: string, key: string) => void }>((set) => ({
  targets: {},
  choose: (trackId, key) => set((s) => ({ targets: { ...s.targets, [trackId]: key } })),
}));

export type EffectSpan = { trackId: string; from: number; to: number };
export const useEffectPicker = create<{ trackId: string; spans: EffectSpan[] }>(() => ({ trackId: "", spans: [] }));

export type Lane = PosScale & { base: number; stepped: boolean; toggle?: boolean; format: (value: number) => string; options?: string[]; unit: string; shown: number; min: number; max: number };

const pan = (v: number) => (Math.abs(v) < 0.02 ? "Center" : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? "left" : "right"}`);
const powerNames = ["Off", "On"];

const stepScale = (max: number): PosScale => ({ toPos: (v) => v / max, fromPos: (p) => Math.round(p * max) });

export function laneOf(track: StudioTrack, key: string): Lane {
  if (key === "volume") return { ...faderScale, base: track.volume, stepped: false, format: formatDb, unit: "dB", shown: 1, min: -60, max: 6 };
  if (key === "pan") return { ...panScale, base: track.pan, stepped: false, format: pan, unit: "%", shown: 100, min: -1, max: 1 };
  if (key === "reverb" || key === "blend") return { ...knobScale({ min: 0, max: 1 }), base: track[key], stepped: false, format: (v) => `${Math.round(v * 100)}%`, unit: "%", shown: 100, min: 0, max: 1 };
  if (isPower(key)) return { ...stepScale(1), base: 1, stepped: true, toggle: true, format: (v) => powerNames[Math.round(v)] ?? "", options: powerNames, unit: "", shown: 1, min: 0, max: 1 };
  const tuned = tuneKnobOf(key);
  if (tuned) return { ...knobScale(tuned), base: track.tune[tuned.key], stepped: false, format: (v) => formatKnob(tuned, v), unit: tuned.unit, shown: tuned.shown, min: tuned.min, max: tuned.max };
  const [, id, name] = key.split(":");
  const effect = track.effects.find((e) => e.id === id);
  const param = effectDef(effect?.type ?? "")?.params.find((p) => p.key === name);
  if (!effect || !param) return { ...faderScale, base: 0, stepped: false, format: String, unit: "", shown: 1, min: -60, max: 6 };
  const { min, max, options, toggle, unit = "" } = param;
  return { ...(options ? stepScale(max) : knobScale(param)), base: effect.params[param.key] ?? param.value, stepped: !!options, toggle, format: (v) => formatParam(param, v), options, unit, shown: 1, min, max };
}

export function savePoints(trackId: string, key: string, points: StudioPoint[], merge?: string) {
  if (points.length > maxPoints) return;
  useStudio.getState().editTrack(
    trackId,
    (t) => {
      const automation = { ...t.automation };
      if (points.length > 0) automation[key] = [...points].sort((a, b) => a.beat - b.beat);
      else delete automation[key];
      return { ...t, automation };
    },
    merge,
  );
}

export const pointAt = (points: StudioPoint[] | undefined, beat: number) => points?.find((p) => Math.abs(p.beat - beat) < close);

export function useLaneShown(trackId: string, key: string) {
  const open = useStudio((s) => s.automation);
  const chosen = useAutomationTargets((s) => s.targets[trackId]);
  return open && chosen === key;
}

export const hideLanes = () => useStudio.getState().set({ automation: false });

export function showLane(trackId: string, key: string) {
  useAutomationTargets.getState().choose(trackId, key);
  useStudio.getState().set({ automation: true });
}

export function toggleKeyframe(track: StudioTrack, key: string, value: number) {
  const points = track.automation[key] ?? [];
  const beat = player.position();
  const hit = pointAt(points, beat);
  savePoints(track.id, key, hit ? points.filter((p) => p !== hit) : [...points, { id: uid(), beat, value }]);
}

export function toggleLane(track: StudioTrack, key: string, value: number, shown: boolean) {
  const points = track.automation[key] ?? [];
  if (!shown) {
    if (points.length === 0) toggleKeyframe(track, key, value);
    return showLane(track.id, key);
  }
  if (points.length === 1 && points[0]?.value === laneOf(track, key).base) savePoints(track.id, key, []);
  hideLanes();
}

export function switchHere(track: StudioTrack, key: string, value: 0 | 1 | null) {
  const beat = player.position();
  const points = (track.automation[key] ?? []).filter((p) => Math.abs(p.beat - beat) >= close);
  savePoints(track.id, key, value === null ? points : [...points, { id: uid(), beat, value }]);
  showLane(track.id, key);
}

const stopBeats = (effect: StudioEffect, bpm: number) => (effectDef(effect.type)?.cue?.seconds(effectValues(effect), bpm) ?? 0) / secondsPerBeat(bpm);

export function stopHere(track: StudioTrack, effect: StudioEffect) {
  const key = cueKey(effect);
  if (!key) return;
  const { bpm, beatsPerBar } = useStudio.getState().doc;
  const now = player.position();
  const from = player.playing ? Math.ceil(now + 0.2 / secondsPerBeat(bpm)) : snapBeat(now);
  const back = Math.ceil((from + stopBeats(effect, bpm)) / beatsPerBar - 0.001) * beatsPerBar;
  savePoints(track.id, key, powerOver(track.automation[key] ?? [], from, back, false));
  showLane(track.id, key);
}

let written = { key: "", beat: 0, at: 0 };

export const writeKnob = (trackId: string, effectId: string, param: string, value: number) => writeLane(trackId, knobKey(effectId, param), value);

export function writeLane(trackId: string, key: string, value: number) {
  const points = useStudio.getState().doc.tracks.find((t) => t.id === trackId)?.automation[key];
  if (!points?.length) return false;
  const beat = player.position();
  const now = performance.now();
  const passed = player.playing && written.key === key && now - written.at < 400 && beat > written.beat ? written.beat : null;
  const kept = passed === null ? points : points.filter((p) => p.beat <= passed || p.beat > beat);
  const near = player.playing ? 0.06 : close;
  const hit = kept.find((p) => Math.abs(p.beat - beat) < near);
  savePoints(trackId, key, hit ? kept.map((p) => (p === hit ? { ...p, value } : p)) : [...kept, { id: uid(), beat, value }], `key${key}`);
  written = { key, beat: hit?.beat ?? beat, at: now };
  return true;
}

export function useAtPlayhead(active: boolean, read: (beat: number) => number, points: StudioPoint[] | undefined) {
  const look = () => {
    const beat = player.position();
    return { value: read(beat), hit: !!pointAt(points, beat) };
  };
  const [shown, setShown] = useState(look);
  const last = useRef(shown);
  useFrame(() => {
    if (!active) return;
    const next = look();
    if (next.value === last.current.value && next.hit === last.current.hit) return;
    last.current = next;
    setShown(next);
  });
  return shown;
}

export const effectPowered = (track: StudioTrack, effect: StudioEffect, beat: number) => poweredAt(track.automation[powerKey(effect.id)], beat);

export function addEffectOver(type: string, spans: EffectSpan[]) {
  const s = useStudio.getState();
  const lanes: [string, string][] = [];
  s.edit((doc) => ({
    ...doc,
    tracks: doc.tracks.map((track) => {
      const mine = spans.filter((x) => x.trackId === track.id);
      if (mine.length === 0) return track;
      const old = track.effects.find((e) => e.type === type && e.on && (cueKey(e) || track.automation[powerKey(e.id)]?.length));
      if (!old && track.effects.length >= 24) return track;
      const effect = old ?? newEffect(type);
      const key = switchKey(effect);
      const cued = cueKey(effect) !== null;
      lanes.push([track.id, key]);
      const points = mine.reduce((all, x) => powerOver(all, cued ? Math.max(x.from, x.to - stopBeats(effect, doc.bpm)) : x.from, x.to, cued ? false : undefined), track.automation[key] ?? []);
      return { ...track, effectsOn: true, effects: old ? track.effects : [...track.effects, effect], automation: { ...track.automation, [key]: points } };
    }),
  }));
  for (const [trackId, key] of lanes) showLane(trackId, key);
  if (lanes[0]) s.selectTrack(lanes[0][0]);
  if (lanes.length > 0) s.set({ bottom: "effects" });
  return lanes.length > 0;
}

export function addEffectLane(trackId: string, type: string) {
  const effect = newEffect(type);
  useStudio.getState().editTrack(trackId, (t) => ({ ...t, effects: [...t.effects, effect], effectsOn: true }));
  showLane(trackId, switchKey(effect));
}
