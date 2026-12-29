import { useState } from "react";
import { LoaderCircle, Plug } from "lucide-react";
import type { StudioPluginInfo } from "@runo/shared";
import { say } from "../actions";
import { effectCategories, effectDefs } from "../engine/effects";
import { loadPlugin, refreshPlugins, usePlugins } from "../engine/plugin-host";
import { openWhenAdded } from "../engine/plugin-windows";
import { pluginCategory, pluginType } from "../engine/plugins";
import type { BrowserItem } from "./browser-card";
import { PluginManager } from "./plugin-manager";

export function usePluginItems(pick: (type: string, name: string) => void, instrument: boolean) {
  const { stage, plugins, manage, windows } = usePlugins();
  const [managing, setManaging] = useState(false);
  const choose = ({ id, name }: StudioPluginInfo) =>
    void loadPlugin(id)
      .then(() => (windows ? openWhenAdded(pluginType(id), () => pick(pluginType(id), name)) : pick(pluginType(id), name)))
      .catch(say);
  const items: BrowserItem[] = plugins.filter((p) => p.instrument === instrument).map((p) => ({ key: pluginType(p.id), name: p.name, blurb: p.maker || "VST3 plugin", group: pluginCategory, words: `vst plugin ${p.category}`, pick: () => choose(p) }));
  const busy = stage === "installing" || stage === "scanning";
  const label = { off: "Set up VST", installing: "Setting up", scanning: "Looking for plugins", ready: "VST plugins" }[stage];
  const Icon = busy ? LoaderCircle : Plug;
  const press = () => (stage === "off" ? void refreshPlugins().catch(say) : setManaging(true));
  const action = manage && (
    <>
      <button type="button" title={stage === "off" ? "Looks for VST3 plugins on the computer that runs Runo" : "Add plugins and folders"} onClick={press} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-background-glass-thick px-3.5 text-sm font-medium hover:bg-background-glass-dense disabled:opacity-60">
        <Icon size={15} className={busy ? "animate-spin" : undefined} /> {label}
      </button>
      {managing && <PluginManager close={() => setManaging(false)} />}
    </>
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
