import { useQuery } from "@tanstack/react-query";
import { sameValue, type StudioEffect, type StudioPreset, type StudioPresetGroup, type StudioPresetPatch, type StudioPresetSave, type StudioSharedPreset, type StudioTrack } from "@runo/shared";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import { effectDef, newEffect, presetEffects } from "./engine/effects";
import { effectPresets } from "./engine/fx-presets";
import { instruments } from "./engine/instruments";
import { isVoiceEffect } from "./engine/plugins";

const presetKey = ["studio", "presets"] as const;
const load = () => api.get<StudioPreset[]>("/studio/presets");
const refresh = () => queryClient.invalidateQueries({ queryKey: presetKey });
const sharedKey = ["studio", "shared-presets"] as const;

export const myPresets = "My Presets";
export const sharedPresets = "Shared";
export type PresetChoice = { key: string; name: string; blurb: string; group: string; saved?: StudioPreset; make: () => StudioEffect[] };

const stock: PresetChoice[] = effectPresets.map((p) => ({ key: p.name, name: p.name, blurb: p.blurb, group: p.category, make: () => presetEffects(p) }));

const named: [RegExp, StudioPresetGroup][] = [
  [/drum|\bkit\b|beat|percussion|snare|kick|\bhats?\b/i, "Drums"],
  [/bass|808/i, "Bass"],
  [/guitar/i, "Guitar"],
  [/back(ing|ground)|ad.?libs?\b|harmon|choir|double/i, "Backing and Adlibs"],
  [/\brap\b|verse/i, "Rap"],
  [/keys|piano|synth|organ|pad\b|strings|brass|horn|woodwind/i, "Keys and Synths"],
];

export function presetGroupFor(track: StudioTrack): StudioPresetGroup {
  if (track.type === "drums" || track.type === "sampler") return "Drums";
  const sound = track.type === "instrument" ? (instruments.find((i) => i.id === track.instrument)?.category ?? "") : "";
  return named.find(([words]) => words.test(`${track.name} ${sound}`))?.[1] ?? (track.type === "instrument" ? "Keys and Synths" : "Lead Vocals");
}

export const effectNames = (effects: { type: string; name?: string }[]) => [...new Set(effects.map((e) => effectDef(e.type)?.name ?? e.name ?? "a VST"))];
const makeOf = (preset: StudioPreset) => () => preset.effects.map(({ on, name, state, ...e }) => ({ ...newEffect(e.type, e.params), on, ...(name && { name }), ...(state && { state }) }));

function blurbOf(effects: StudioPresetSave["effects"]) {
  const names = effectNames(effects);
  return `${names.slice(0, 4).join(", ")}${names.length > 4 ? ` and ${names.length - 4} more` : ""}`;
}

export function usePresets(): PresetChoice[] {
  const { data = [] } = useQuery({ queryKey: presetKey, queryFn: load });
  const saved = data.map((p) => ({ key: p.id, saved: p, name: p.name, blurb: p.blurb || blurbOf(p.effects), group: myPresets, make: makeOf(p) }));
  return [...saved, ...stock];
}

export function useSharedPresets(open: boolean): StudioSharedPreset[] {
  return useQuery({ queryKey: sharedKey, queryFn: () => api.get<StudioSharedPreset[]>("/studio/shared-presets"), enabled: open, staleTime: 0 }).data ?? [];
}

type About = Pick<StudioPresetSave, "blurb" | "group" | "shared">;
const plain: About = { blurb: "", group: "", shared: false };
export const presetOf = (name: string, effects: StudioEffect[], about = plain): StudioPresetSave => ({ ...about, name: name.trim().slice(0, 80), blurb: about.blurb.trim().slice(0, 80), effects: effects.filter((e) => !isVoiceEffect(e)).map(({ type, on, params, name, state }) => ({ type, on, params, ...(name && { name }), ...(state && { state }) })) });

export async function savePreset(preset: StudioPresetSave) {
  await api.post<StudioPreset>("/studio/presets", preset);
  await refresh();
}

export async function changePreset(id: string, patch: StudioPresetPatch) {
  await api.patch<StudioPreset>(`/studio/presets/${id}`, patch);
  await refresh();
}

export async function openShared(id: string): Promise<PresetChoice> {
  const preset = await api.get<StudioPreset>(`/studio/shared-presets/${id}`);
  return { key: id, name: preset.name, blurb: preset.blurb, group: sharedPresets, make: makeOf(preset) };
}

export async function copyPreset(id: string) {
  const [{ name, blurb, group, effects }, mine] = await Promise.all([api.get<StudioPreset>(`/studio/shared-presets/${id}`), load()]);
  const taken = new Set(mine.map((p) => p.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name.slice(0, 75)} ${n}`;
  await savePreset({ name: free, blurb, group, effects, shared: false });
  return free;
}

export async function takeDownPreset(id: string) {
  await api.del(`/studio/shared-presets/${id}`);
  await queryClient.invalidateQueries({ queryKey: sharedKey });
}

export async function removePreset(id: string) {
  await api.del(`/studio/presets/${id}`);
  await refresh();
}

export async function keepPresets(found: StudioPresetSave[]) {
  const taken = new Set((await load()).map((p) => p.name.toLowerCase()));
  const names = new Set(found.map((p) => p.name).filter((name) => !taken.has(name.toLowerCase())));
  let kept = 0;
  for (const name of names) {
    const same = found.filter((p) => p.name === name);
    const uses = (p: StudioPresetSave) => same.filter((x) => sameValue(x.effects, p.effects)).length;
    const [best] = [...same].sort((a, b) => uses(b) - uses(a));
    if (!best) continue;
    await api.post<StudioPreset>("/studio/presets", best);
    kept++;
  }
  if (kept > 0) await refresh();
  return kept;
}
