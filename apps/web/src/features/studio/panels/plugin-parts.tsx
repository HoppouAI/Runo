import { useState, type ReactNode } from "react";
import { AppWindow, Search } from "lucide-react";
import type { StudioEffect, StudioTrack } from "@runo/shared";
import { say } from "../actions";
import { tryAgain, usePluginTrouble } from "../engine/freeze";
import type { FxParam } from "../engine/fx-core";
import { usePlugins } from "../engine/plugin-host";
import { openPluginWindow, usePluginWindows } from "../engine/plugin-windows";
import { isPluginType } from "../engine/plugins";

const many = 12;

export function PluginBody({ track, effect, params, control }: { track: StudioTrack; effect: StudioEffect; params: FxParam[]; control: (param: FxParam) => ReactNode }) {
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const shown = params.filter((p) => p.label.toLowerCase().includes(words));
  const windows = usePlugins((s) => s.windows);
  return (
    <>
      <PluginTrouble trackId={track.id} />
      {(windows || params.length > many) && (
        <div className="flex shrink-0 items-center gap-2">
          {params.length > many && (
            <label className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-background-glass-thin px-2">
              <Search size={13} className="shrink-0 text-foreground-tertiary" />
              <input aria-label="Find a knob" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Find one of ${params.length} knobs`} className="w-full min-w-0 bg-transparent text-xs outline-none" />
            </label>
          )}
          <WindowButton trackId={track.id} effect={effect} />
        </div>
      )}
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] items-end gap-x-2 gap-y-3 overflow-y-auto pt-1 pb-1">
        {shown.map(control)}
        {shown.length === 0 && <span className="col-span-full py-6 text-center text-xs text-foreground-tertiary">No knob is called that</span>}
      </div>
    </>
  );
}

export function WindowButton({ trackId, effect }: { trackId: string; effect: StudioEffect }) {
  const windows = usePlugins((s) => s.windows);
  const busy = usePluginWindows((s) => s.open.includes(effect.id));
  if (!windows) return null;
  return (
    <button type="button" disabled={busy} onClick={() => void openPluginWindow(trackId, effect).catch(say)} title="Opens the plugin's own window on this computer" className="flex h-7 shrink-0 items-center gap-1.5 self-start rounded-lg bg-background-glass-thick px-2.5 text-xs font-medium hover:bg-background-glass-dense disabled:opacity-50">
      <AppWindow size={13} /> {busy ? "Window is open" : "Open window"}
    </button>
  );
}

function PluginTrouble({ trackId }: { trackId: string }) {
  const trouble = usePluginTrouble((s) => s.trouble[trackId]);
  if (!trouble) return null;
  return (
    <div className="flex shrink-0 items-center gap-2 text-xs text-accent-error">
      <span className="line-clamp-2 min-w-0 flex-1" title={trouble}>
        {trouble}
      </span>
      <button type="button" onClick={tryAgain} className="shrink-0 font-semibold underline">
        Try again
      </button>
    </div>
  );
}

export const missingName = (effect: StudioEffect) => (isPluginType(effect.type) ? effect.name || "A plugin" : "");
