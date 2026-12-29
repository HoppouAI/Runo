import { create } from "zustand";
import type { StudioEffect, StudioPluginOpen, StudioPluginWindow } from "@runo/shared";
import { api } from "@/lib/api";
import { useStudio } from "../studio-store";
import { pluginDef, pluginSettings, rawOf, shownOf } from "./plugins";

const lookMs = 400;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const usePluginWindows = create<{ open: string[] }>(() => ({ open: [] }));

const effectsNow = () => useStudio.getState().doc.tracks.flatMap((track) => track.effects.map((effect) => ({ trackId: track.id, effect })));
const knobsOf = (effect: StudioEffect) => Object.fromEntries((pluginDef(effect.type)?.params ?? []).map((p) => [p.key, rawOf(p, effect.params[p.key] ?? p.value)]));

function take(trackId: string, effectId: string, { values, state }: Pick<StudioPluginWindow, "values" | "state">) {
  const change = (e: StudioEffect): StudioEffect => {
    if (e.id !== effectId) return e;
    const params = { ...e.params };
    for (const knob of pluginDef(e.type)?.params ?? []) {
      const raw = values[knob.key];
      if (raw === undefined) continue;
      const shown = shownOf(knob, raw);
      if (Math.abs(shown - knob.value) < 1e-6) delete params[knob.key];
      else params[knob.key] = shown;
    }
    return { ...e, params, ...(state === null ? {} : { state }) };
  };
  useStudio.getState().editTrack(trackId, (t) => ({ ...t, effects: t.effects.map(change) }), `!window${effectId}`);
}

export async function openPluginWindow(trackId: string, effect: StudioEffect) {
  if (usePluginWindows.getState().open.includes(effect.id)) return;
  usePluginWindows.setState((s) => ({ open: [...s.open, effect.id] }));
  try {
    const { id, values, state } = pluginSettings(effect);
    let view = await api.post<StudioPluginWindow>("/studio/plugins/windows", { id, values, state } satisfies StudioPluginOpen);
    const path = `/studio/plugins/windows/${view.id}`;
    let seen: Record<string, number> = {};
    let known = knobsOf(effect);
    const current = () => effectsNow().find((e) => e.trackId === trackId && e.effect.id === effect.id)?.effect;
    while (view.open) {
      await nap(lookMs);
      const now = current();
      if (!now) return void (await api.del(path));
      const turned = Object.fromEntries(Object.entries(knobsOf(now)).filter(([key, value]) => Math.abs(value - (known[key] ?? value)) > 1e-4));
      const mine = Object.keys(turned).length > 0;
      view = mine ? await api.put<StudioPluginWindow>(path, { values: turned }) : await api.get<StudioPluginWindow>(path);
      const moved = Object.fromEntries(Object.entries(view.values).filter(([key, value]) => value !== seen[key] && !(key in turned)));
      seen = view.values;
      known = { ...known, ...turned };
      if (!view.open || Object.keys(moved).length === 0) continue;
      take(trackId, effect.id, { values: moved, state: null });
      const after = current();
      if (after) known = { ...known, ...Object.fromEntries(Object.entries(knobsOf(after)).filter(([key]) => key in moved)) };
    }
    if (view.state !== null) take(trackId, effect.id, view);
    if (view.error) throw new Error(view.error);
  } finally {
    usePluginWindows.setState((s) => ({ open: s.open.filter((id) => id !== effect.id) }));
  }
}

export function openWhenAdded(type: string, add: () => void) {
  const had = new Set(effectsNow().map((e) => e.effect.id));
  add();
  const made = effectsNow().find((e) => e.effect.type === type && !had.has(e.effect.id));
  return made ? openPluginWindow(made.trackId, made.effect) : Promise.resolve();
}
