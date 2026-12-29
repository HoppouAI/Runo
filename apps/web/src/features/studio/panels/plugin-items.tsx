import { useEffect, useRef } from "react";
import { LoaderCircle, Plug, RefreshCw } from "lucide-react";
import type { StudioPluginInfo } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { say } from "../actions";
import { effectCategories, effectDefs } from "../engine/effects";
import { loadPlugin, readPlugins, refreshPlugins, usePlugins } from "../engine/plugin-host";
import { pluginCategory, pluginType } from "../engine/plugins";
import type { BrowserItem } from "./browser-card";

const lookMs = 1500;

function useLibrary() {
  const library = usePlugins();
  const { stage } = library;
  const before = useRef(stage);
  useEffect(() => void readPlugins().catch(() => undefined), []);
  useEffect(() => {
    const was = before.current;
    before.current = stage;
    if (stage === "installing" || stage === "scanning") {
      const timer = setInterval(() => void readPlugins().catch(() => undefined), lookMs);
      return () => clearInterval(timer);
    }
    if (was === stage || was === "off") return;
    const { plugins, error, folders, broken } = usePlugins.getState();
    if (error) return void toast.error(error);
    if (plugins.length === 0) return void toast.info(`No VST3 plugins were found. Runo looks in ${folders.join(" and ")}`);
    toast.success(`${plugins.length} plugin${plugins.length === 1 ? "" : "s"} ready${broken.length > 0 ? `, ${broken.length} could not be opened` : ""}`);
  }, [stage]);
  return library;
}

export function usePluginItems(pick: (type: string, name: string) => void, instrument: boolean) {
  const { stage, plugins, manage } = useLibrary();
  const choose = ({ id, name }: StudioPluginInfo) =>
    void loadPlugin(id)
      .then(() => pick(pluginType(id), name))
      .catch(say);
  const items: BrowserItem[] = plugins.filter((p) => p.instrument === instrument).map((p) => ({ key: pluginType(p.id), name: p.name, blurb: p.maker || "VST3 plugin", group: pluginCategory, words: `vst plugin ${p.category}`, pick: () => choose(p) }));
  const busy = stage === "installing" || stage === "scanning";
  const label = { off: "Set up VST", installing: "Setting up", scanning: "Looking for plugins", ready: "Find new VSTs" }[stage];
  const Icon = busy ? LoaderCircle : stage === "off" ? Plug : RefreshCw;
  const action = manage && (
    <button type="button" disabled={busy} title="Looks for VST3 plugins on the computer that runs Runo" onClick={() => void refreshPlugins().catch(say)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-background-glass-thick px-3.5 text-sm font-medium hover:bg-background-glass-dense disabled:opacity-60">
      <Icon size={15} className={busy ? "animate-spin" : undefined} /> {label}
    </button>
  );
  return { items, action, groups: items.length > 0 ? [pluginCategory] : [] };
}

export function useEffectItems(pick: (type: string) => void) {
  const plugins = usePluginItems(pick, false);
  return {
    groups: [...plugins.groups, ...effectCategories],
    items: [...effectDefs.map((d) => ({ key: d.type, name: d.name, blurb: d.blurb, group: d.category, words: d.words, pick: () => pick(d.type) })), ...plugins.items],
    action: plugins.action,
  };
}
