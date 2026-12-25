import type { StudioEffect, StudioTrack } from "@runo/shared";
import { automationAt, faderScale, knobScale, panScale, type PosScale } from "../model";
import { effectDef, effectValues } from "./effects";

export const knobKey = (effectId: string, param: string) => `fx:${effectId}:${param}`;

export function scaleOf(track: StudioTrack, key: string): PosScale | null {
  if (key === "volume") return faderScale;
  if (key === "pan") return panScale;
  const [, id, name] = key.split(":");
  const param = effectDef(track.effects.find((e) => e.id === id)?.type ?? "")?.params.find((p) => p.key === name);
  return param ? knobScale(param) : null;
}

export const ridesKnobs = (track: StudioTrack) => Object.entries(track.automation).some(([key, points]) => key.startsWith("fx:") && points.length > 0);

export function valuesAt(track: StudioTrack, effect: StudioEffect, beat: number | null) {
  const values = effectValues(effect);
  if (beat === null) return values;
  for (const name of Object.keys(values)) {
    const key = knobKey(effect.id, name);
    const points = track.automation[key];
    const scale = points?.length ? scaleOf(track, key) : null;
    if (points && scale) values[name] = automationAt(points, beat, values[name] ?? 0, scale);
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
