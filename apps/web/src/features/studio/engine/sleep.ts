import type { StudioDoc, StudioTrack } from "@runo/shared";
import { isHeard } from "../groups";
import { regionEnd } from "../model";
import { effectDef, effectValues } from "./effects";
import { divisions, divisionSeconds } from "./fx-core";
import { activeEffects, isTuned } from "./graph";

export const silent = 0.0002;
export const canSleep = (track: StudioTrack) => isTuned(track) || activeEffects(track).length > 0;

export function soundsIn(track: StudioTrack, doc: StudioDoc, from: number, to: number) {
  if (!isHeard(doc, track)) return false;
  const { cycle } = doc;
  const wraps = cycle.on && from < cycle.end && to > cycle.end;
  const spans = wraps ? [[from, cycle.end] as const, [cycle.start, cycle.start + to - cycle.end] as const] : [[from, to] as const];
  return track.regions.some((r) => spans.some(([a, b]) => r.start < b && regionEnd(r) > a));
}

export const slowSeconds = (track: StudioTrack, doc: StudioDoc) => activeEffects(track).reduce((sum, e) => sum + (effectDef(e.type)?.cue?.seconds(effectValues(e), doc.bpm) ?? 0), 0);

export function quietSeconds(track: StudioTrack, doc: StudioDoc) {
  const echoes = activeEffects(track)
    .filter((e) => effectDef(e.type)?.category === "Delay")
    .map((e) => {
      const { time = 0, left = 0, right = 0, free = 0, gap = 0 } = effectValues(e);
      return gap / 1000 + Math.max(free / 1000, ...[time, left, right].map((at) => (at < divisions.length ? divisionSeconds(at, doc.bpm) : 0)));
    });
  return 1.2 + slowSeconds(track, doc) + Math.max(0, ...echoes);
}
