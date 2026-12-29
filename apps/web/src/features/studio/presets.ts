import { useQuery } from "@tanstack/react-query";
import { sameValue, type StudioEffect, type StudioPreset, type StudioPresetSave, type StudioTrack } from "@runo/shared";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import { effectDef, newEffect, presetEffects } from "./engine/effects";
import { effectPresets, type FxPreset } from "./engine/fx-presets";
import { instruments } from "./engine/instruments";

const presetKey = ["studio", "presets"] as const;
const load = () => api.get<StudioPreset[]>("/studio/presets");
const refresh = () => queryClient.invalidateQueries({ queryKey: presetKey });

export const myPresets = "My Presets";
export type PresetChoice = { key: string; name: string; blurb: string; group: string; id?: string; note?: string; make: () => StudioEffect[] };

const stock: PresetChoice[] = effectPresets.map((p) => ({ key: p.name, name: p.name, blurb: p.blurb, group: p.category, make: () => presetEffects(p) }));

const named: [RegExp, FxPreset["category"]][] = [
  [/drum|\bkit\b|beat|percussion|snare|kick|\bhats?\b/i, "Drums"],
  [/bass|808/i, "Bass"],
  [/guitar/i, "Guitar"],
  [/back(ing|ground)|ad.?libs?\b|harmon|choir|double/i, "Backing and Adlibs"],
  [/\brap\b|verse/i, "Rap"],
  [/keys|piano|synth|organ|pad\b|strings|brass|horn|woodwind/i, "Keys and Synths"],
];

export function presetGroupFor(track: StudioTrack): string {
  if (track.type === "drums" || track.type === "sampler") return "Drums";
  const sound = track.type === "instrument" ? (instruments.find((i) => i.id === track.instrument)?.category ?? "") : "";
  return named.find(([words]) => words.test(`${track.name} ${sound}`))?.[1] ?? (track.type === "instrument" ? "Keys and Synths" : "Lead Vocals");
}

function blurbOf(effects: StudioPresetSave["effects"]) {
  const names = [...new Set(effects.map((e) => effectDef(e.type)?.name ?? e.type))];
  return `${names.slice(0, 4).join(", ")}${names.length > 4 ? ` and ${names.length - 4} more` : ""}`;
}

export function usePresets(): PresetChoice[] {
  const { data = [] } = useQuery({ queryKey: presetKey, queryFn: load });
  const saved = data.map((p) => ({ key: p.id, id: p.id, note: p.blurb, name: p.name, blurb: p.blurb || blurbOf(p.effects), group: myPresets, make: () => p.effects.map((e) => ({ ...newEffect(e.type, e.params), on: e.on })) }));
  return [...saved, ...stock];
}

export const presetOf = (name: string, effects: StudioEffect[], blurb = ""): StudioPresetSave => ({ name: name.trim().slice(0, 80), blurb: blurb.trim().slice(0, 80), effects: effects.map(({ type, on, params }) => ({ type, on, params })) });

export async function savePreset(preset: StudioPresetSave) {
  await api.post<StudioPreset>("/studio/presets", preset);
  await refresh();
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
