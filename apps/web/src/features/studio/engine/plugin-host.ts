import { create } from "zustand";
import { packPluginRun, type StudioDoc, type StudioPlugin, type StudioPluginLibrary } from "@runo/shared";
import { api } from "@/lib/api";
import { useStudio } from "../studio-store";
import { addPlugin, isPluginType, pluginDef, pluginId, pluginType, setPluginRunner } from "./plugins";

const empty: StudioPluginLibrary = { stage: "off", error: "", plugins: [], broken: [], folders: [], added: [], windows: false, manage: false };
export const usePlugins = create<StudioPluginLibrary>(() => empty);

const gone = new Set<string>();
const loading = new Map<string, Promise<void>>();

setPluginRunner(async (run, audio, signal) => {
  const res = await fetch("/api/studio/plugins/run", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: packPluginRun(run, audio), signal });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "The plugin did not work");
  return new Float32Array(await res.arrayBuffer());
});

export async function readPlugins() {
  const library = await api.get<StudioPluginLibrary>("/studio/plugins");
  usePlugins.setState(library);
  for (const { id } of library.plugins) gone.delete(pluginType(id));
  return library;
}

export async function refreshPlugins() {
  usePlugins.setState(await api.post<StudioPluginLibrary>("/studio/plugins/refresh"));
}

export function loadPlugin(id: string) {
  if (pluginDef(pluginType(id))) return Promise.resolve();
  const running = loading.get(id);
  if (running) return running;
  const work = api
    .get<StudioPlugin>(`/studio/plugins/${id}`)
    .then(addPlugin)
    .finally(() => loading.delete(id));
  loading.set(id, work);
  return work;
}

const missing = (doc: StudioDoc) => [...new Set(doc.tracks.flatMap((t) => t.effects.filter((e) => isPluginType(e.type) && !pluginDef(e.type) && !gone.has(e.type)).map((e) => pluginId(e.type))))];

export async function wakePlugins() {
  const wanted = missing(useStudio.getState().doc);
  if (wanted.length === 0) return;
  await Promise.allSettled(wanted.map(loadPlugin));
  for (const id of wanted) if (!pluginDef(pluginType(id))) gone.add(pluginType(id));
  if (wanted.every((id) => gone.has(pluginType(id)))) return;
  const fresh = (doc: StudioDoc) => ({ ...doc, tracks: doc.tracks.map((t) => (t.effects.some((e) => isPluginType(e.type)) ? { ...t } : t)) });
  useStudio.setState((s) => {
    const base = fresh(s.base);
    return { base, doc: s.doc === s.base ? base : fresh(s.doc) };
  });
}
