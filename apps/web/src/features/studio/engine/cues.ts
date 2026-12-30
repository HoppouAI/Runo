import type { StudioEffect, StudioPoint, StudioTrack } from "@runo/shared";
import { knobKey, poweredAt, powerKey, valuesAt } from "./automation";
import { effectDef } from "./effects";
import type { FxNode } from "./fx-core";

const [playing, stopped] = [-1, 2];
const apart = 0.001;

export const cueKey = (effect: StudioEffect) => {
  const key = effectDef(effect.type)?.cue?.key;
  return key ? knobKey(effect.id, key) : null;
};
export const switchKey = (effect: StudioEffect) => cueKey(effect) ?? powerKey(effect.id);
const cuesOf = (track: StudioTrack, effect: StudioEffect) => track.automation[cueKey(effect) ?? ""] ?? [];

export function moveKnobs(node: FxNode, track: StudioTrack, effect: StudioEffect, beat: number | null, now: number | null) {
  const values = valuesAt(track, effect, beat);
  const key = effectDef(effect.type)?.cue?.key;
  if (node.cue && key) {
    const cued = cuesOf(track, effect).length > 0;
    if (cued) delete values[key];
    else if (node.cued) node.cue.cancelScheduledValues(now ?? 0);
    node.cued = cued;
  }
  node.update(values, now);
}

export function settleCue(node: FxNode, track: StudioTrack, effect: StudioEffect, beat: number, now: number | null) {
  const points = cuesOf(track, effect);
  if (!node.cue || points.length === 0) return;
  const value = poweredAt(points, beat, false) ? stopped : playing;
  if (now === null) return void (node.cue.value = value);
  node.cue.cancelScheduledValues(now);
  node.cue.setValueAtTime(value, now);
}

export function scheduleCues(node: FxNode, track: StudioTrack, effect: StudioEffect, fromBeat: number, toBeat: number, at: (beat: number) => number, fresh: boolean) {
  const points: StudioPoint[] = cuesOf(track, effect);
  const { cue } = node;
  if (!cue || points.length === 0) return;
  let on = poweredAt(points, fromBeat - 1e-6, false);
  const begin = at(fromBeat);
  if (fresh) {
    cue.cancelScheduledValues(begin);
    cue.setValueAtTime(on ? stopped : playing, begin);
  }
  for (const p of points) {
    if (p.beat < fromBeat - 1e-6 || p.beat >= toBeat - 1e-6) continue;
    const next = p.value >= 0.5;
    if (next === on) continue;
    cue.setValueAtTime(next ? 1 : 0, Math.max(at(p.beat), fresh ? begin + apart : 0));
    on = next;
  }
}
