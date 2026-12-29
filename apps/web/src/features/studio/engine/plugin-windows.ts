import type { StudioEffect, StudioPluginOpen, StudioPluginWindow } from "@runo/shared";
import { api } from "@/lib/api";
import { useStudio } from "../studio-store";
import { pluginDef, pluginSettings, shownOf } from "./plugins";

const lookMs = 400;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isOpen = new Set<string>();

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
  if (isOpen.has(effect.id)) return;
  isOpen.add(effect.id);
  try {
    const { id, values, state } = pluginSettings(effect);
    let view = await api.post<StudioPluginWindow>("/studio/plugins/windows", { id, values, state } satisfies StudioPluginOpen);
    const path = `/studio/plugins/windows/${view.id}`;
    let seen = "";
    while (view.open) {
      await nap(lookMs);
      if (!useStudio.getState().doc.tracks.some((t) => t.id === trackId && t.effects.some((e) => e.id === effect.id))) return void (await api.del(path));
      view = await api.get<StudioPluginWindow>(path);
      const now = JSON.stringify(view.values);
      if (view.open && now !== seen && now !== "{}") take(trackId, effect.id, { values: view.values, state: null });
      seen = now;
    }
    if (view.state !== null) take(trackId, effect.id, view);
    if (view.error) throw new Error(view.error);
  } finally {
    isOpen.delete(effect.id);
  }
}
