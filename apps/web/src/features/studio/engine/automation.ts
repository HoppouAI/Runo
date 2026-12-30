import type { StudioEffect, StudioPoint, StudioTrack } from "@runo/shared";
import { automationAt, knobScale, uid } from "../model";
import { effectDef, effectValues } from "./effects";
import type { FxParam } from "./fx-core";
import { isTuneLane } from "./tune-knobs";

export const knobKey = (effectId: string, param: string) => `fx:${effectId}:${param}`;

export const powerKey = (effectId: string) => knobKey(effectId, "on");
export const isPower = (key: string) => key.startsWith("fx:") && key.endsWith(":on");
const isSwitch = (key: string) => isPower(key) || (key.startsWith("fx:") && key.endsWith(":stopped"));
const isKnob = (key: string) => key.startsWith("fx:") && !isSwitch(key);

export const ridesKnobs = (track: StudioTrack) => Object.entries(track.automation).some(([key, points]) => isKnob(key) && points.length > 0);

export function sameTimed(a: StudioTrack, b: StudioTrack) {
  if (a.automation === b.automation) return true;
  const keys = new Set([...Object.keys(a.automation), ...Object.keys(b.automation)]);
  return [...keys].every((key) => isKnob(key) || isTuneLane(key) || a.automation[key] === b.automation[key]);
}

export function poweredAt(points: StudioPoint[] | undefined, beat: number, start?: boolean) {
  const first = points?.[0];
  if (!points || !first) return true;
  if (beat < first.beat) return start ?? first.value < 0.5;
  return (points.findLast((p) => p.beat <= beat) ?? first).value >= 0.5;
}

export function powerOver(points: StudioPoint[], from: number, to: number, start?: boolean): StudioPoint[] {
  const before = points.length > 0 && poweredAt(points, from - 1e-6, start);
  const after = points.length > 0 && poweredAt(points, to, start);
  const kept = points.filter((p) => p.beat < from || p.beat > to);
  if (!before) kept.push({ id: uid(), beat: from, value: 1 });
  if (!after) kept.push({ id: uid(), beat: to, value: 0 });
  return kept.sort((a, b) => a.beat - b.beat);
}

const heldAt = (points: StudioPoint[], beat: number) => (points.findLast((p) => p.beat <= beat) ?? points[0])?.value;

export const knobAt = (param: FxParam, points: StudioPoint[], beat: number, base: number) => (param.toggle ? Number(poweredAt(points, beat, false)) : param.options ? (heldAt(points, beat) ?? base) : automationAt(points, beat, base, knobScale(param)));

export function valuesAt(track: StudioTrack, effect: StudioEffect, beat: number | null) {
  const values = effectValues(effect);
  if (beat === null) return values;
  for (const param of effectDef(effect.type)?.params ?? []) {
    const points = track.automation[knobKey(effect.id, param.key)];
    const base = values[param.key] ?? param.value;
    if (points?.length) values[param.key] = knobAt(param, points, beat, base);
  }
  return values;
}

export function remapKnobs(track: StudioTrack, ids: Map<string, string>): StudioTrack["automation"] {
  return Object.fromEntries(
    Object.entries(track.automation).flatMap(([key, points]) => {
      const [kind, id, name] = key.split(":");
      if (kind !== "fx") return [[key, points]];
      const next = ids.get(id ?? "");
      return next && name ? [[knobKey(next, name), points]] : [];
    }),
  );
}
