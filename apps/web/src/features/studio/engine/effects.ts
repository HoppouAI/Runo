import type { StudioEffect, StudioTrackType } from "@runo/shared";
import { uid } from "../model";
import type { FxCategory, FxDef, FxParam } from "./fx-core";
import { isPluginType, pluginDef, pluginText } from "./plugins";
import { effectPresets, type FxPreset } from "./fx-presets";
import { chopFx } from "./fx-chop";
import { doll } from "./fx-doll";
import { sidechain } from "./fx-duck";
import { hyperFx } from "./fx-hyper";
import { rackFx } from "./fx-rack";
import { singFx } from "./fx-sing";
import { tapeStop } from "./fx-tape-stop";
import { spaceFx } from "./fx-space";
import { toneFx } from "./fx-tone";
import { voiceFx } from "./fx-voice";
import { riser } from "./riser";

const order: FxCategory[] = ["Voice", "Hyperpop and Glitch", "One Knob", "Clean Up", "Dynamics", "EQ", "Amp and Distortion", "Delay", "Reverb", "Modulation", "Pitch", "Rhythmic", "Utility"];
export const effectDefs: FxDef[] = [...toneFx, ...spaceFx, ...rackFx, tapeStop, ...voiceFx, ...chopFx, ...singFx, doll, ...hyperFx, sidechain, riser].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
export const effectCategories = order;

const byType = new Map(effectDefs.map((d) => [d.type, d]));
export const effectDef = (type: string) => byType.get(type) ?? pluginDef(type);

export function newEffect(type: string, params: Record<string, number> = {}): StudioEffect {
  const def = effectDef(type);
  if (isPluginType(type)) return { id: uid(), type, on: true, collapsed: false, params, name: def?.name.slice(0, 80) };
  return { id: uid(), type, on: true, collapsed: false, params: { ...Object.fromEntries((def?.params ?? []).map((p) => [p.key, p.value])), ...params } };
}

export function effectValues(effect: StudioEffect) {
  const def = effectDef(effect.type);
  return Object.fromEntries((def?.params ?? []).map((p) => [p.key, effect.params[p.key] ?? p.value]));
}

export function formatParam(param: FxParam, value: number) {
  if (param.options) return param.options[Math.round(value)] ?? "";
  if (param.texts) return pluginText(param, value);
  if (param.unit === "Hz") return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)} kHz` : `${value < 10 ? value.toFixed(2) : Math.round(value)} Hz`;
  if (param.unit === "dB") return `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;
  if (param.unit === "ms") return `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`;
  if (param.unit === "%") return `${Math.round(value)}%`;
  if (param.unit === "st") return `${value > 0 ? "+" : ""}${Math.round(value)} st`;
  if (param.unit === ":1") return `${value.toFixed(1)}:1`;
  if (param.unit === "s") return `${value.toFixed(1)} s`;
  if (param.step === 1) return String(Math.round(value));
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export const startingEffects = (type: StudioTrackType | "guitar" | "bass"): StudioEffect[] => {
  const name = type === "guitar" ? "Sparkling Clean" : type === "bass" ? "Solid Bass" : "";
  return presetEffects(effectPresets.find((p) => p.name === name));
};

export const presetEffects = (preset: FxPreset | undefined) => (preset?.effects ?? []).map(([type, params]) => newEffect(type, params));
