import { ChevronsLeftRight, GripVertical, Power, X } from "lucide-react";
import type { StudioEffect, StudioTrack } from "@runo/shared";
import { cn } from "@/lib/cn";
import { filled } from "@/lib/color";
import { powerKey } from "../engine/automation";
import { effectDef } from "../engine/effects";
import { isPluginType } from "../engine/plugins";
import { effectPowered, stopHere, useAtPlayhead } from "../keyframes";
import { useStudio } from "../studio-store";
import { WideBody, wideWidth } from "./effect-knobs";
import { SwitchKeyframes } from "./keyframe-button";
import { ParamControl } from "./param-control";
import { missingName, PluginBody } from "./plugin-parts";

export const effectDrag = "application/x-runo-effect";

export function EffectCard({ track, effect, index }: { track: StudioTrack; effect: StudioEffect; index: number }) {
  const def = effectDef(effect.type);
  const { editTrack, lookTrack } = useStudio.getState();
  const patch = (change: Partial<StudioEffect>) => editTrack(track.id, (t) => ({ ...t, effects: t.effects.map((e) => (e.id === effect.id ? { ...e, ...change } : e)) }));
  const switches = track.automation[powerKey(effect.id)];
  const switched = !!switches?.length;
  const live = useAtPlayhead(switched, (beat) => (effectPowered(track, effect, beat) ? 1 : 0), switches);
  const awake = effect.on && (!switched || live.value === 1);
  const collapse = (all: boolean) => lookTrack(track.id, (t) => ({ ...t, effects: t.effects.map((e) => (all || e.id === effect.id ? { ...e, collapsed: !effect.collapsed } : e)) }));
  const remove = () => editTrack(track.id, (t) => ({ ...t, effects: t.effects.filter((e) => e.id !== effect.id), automation: Object.fromEntries(Object.entries(t.automation).filter(([k]) => !k.startsWith(`fx:${effect.id}:`))) }));
  const drop = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData(effectDrag);
    if (!id || id === effect.id) return;
    e.preventDefault();
    editTrack(track.id, (t) => {
      const moved = t.effects.find((x) => x.id === id);
      if (!moved) return t;
      const from = t.effects.indexOf(moved);
      const rest = t.effects.filter((x) => x.id !== id);
      rest.splice(rest.findIndex((x) => x.id === effect.id) + (from < index ? 1 : 0), 0, moved);
      return { ...t, effects: rest };
    });
  };
  if (!def) {
    const name = missingName(effect);
    if (!name) return null;
    return (
      <div className="flex h-full w-44 shrink-0 flex-col items-center justify-center gap-2 rounded-xl bg-background-tertiary px-4 text-center">
        <span className="text-[13px] font-semibold">{name}</span>
        <span className="text-xs text-foreground-tertiary">This VST isn't on this server, so you hear the track without it.</span>
        <button type="button" onClick={remove} className="text-xs text-foreground-secondary hover:text-foreground-primary">
          Remove
        </button>
      </div>
    );
  }
  const plugin = isPluginType(effect.type);
  const knobs = def.params.filter((p) => !p.options);
  const menus = def.params.filter((p) => p.options);
  const faders = effect.type === "graphic";
  const single = !plugin && knobs.length === 1;
  return (
    <div
      onDragOver={(e) => e.dataTransfer.types.includes(effectDrag) && e.preventDefault()}
      onDrop={drop}
      className={cn("flex h-full shrink-0 flex-col rounded-xl bg-background-tertiary", effect.collapsed ? "w-11 items-center" : single && menus.length === 0 ? "w-40" : "")}
      style={effect.collapsed || single ? undefined : { width: def.wide ? wideWidth(def) : plugin ? Math.min(430, Math.max(230, def.params.length * 92 + 28)) : faders || def.cue ? 340 : Math.max(200, Math.ceil(knobs.length / (menus.length > 1 ? 1 : 2)) * 74 + 28) }}
    >
      <div className={cn("flex shrink-0 items-center gap-1 px-2 py-2", effect.collapsed && "flex-col px-0")}>
        <button type="button" aria-label={effect.on ? "Turn off" : "Turn on"} title={effect.on ? "Turn off" : "Turn on"} onClick={() => patch({ on: !effect.on })} className={cn("flex size-6 items-center justify-center rounded-md", !effect.on && "bg-background-glass-thick text-foreground-tertiary")} style={effect.on ? filled(track.color) : undefined}>
          <Power size={13} strokeWidth={2.5} />
        </button>
        {!effect.collapsed && <SwitchKeyframes track={track} lane={powerKey(effect.id)} label={`Switch ${def.name} on or off at the playhead`} on="Turn on" off="Turn off" hit={switched && live.hit} />}
        {!effect.collapsed && (
          <span draggable onDragStart={(e) => e.dataTransfer.setData(effectDrag, effect.id)} className="flex min-w-0 flex-1 cursor-grab items-center gap-0.5" title={`${def.blurb} Drag to reorder.`}>
            <GripVertical size={12} className="shrink-0 text-foreground-inactive" />
            <span className="truncate text-[13px] font-semibold">{def.name}</span>
          </span>
        )}
        <button type="button" aria-label="Collapse" title="Collapse (Alt+click for all)" onClick={(e) => collapse(e.altKey)} className="flex size-6 items-center justify-center rounded-md text-foreground-tertiary hover:text-foreground-primary">
          <ChevronsLeftRight size={13} />
        </button>
        <button type="button" aria-label={`Remove ${def.name}`} title="Remove" onClick={remove} className="flex size-6 items-center justify-center rounded-md text-foreground-tertiary hover:text-foreground-primary">
          <X size={14} />
        </button>
      </div>
      {effect.collapsed ? (
        <span className="mt-1 text-xs font-semibold text-foreground-secondary [writing-mode:vertical-rl]">{def.name}</span>
      ) : (
        <div className={cn("flex min-h-0 flex-1 flex-col justify-center-safe overflow-x-hidden overflow-y-auto px-3 pb-1.5 transition-opacity duration-100 [scrollbar-width:thin]", def.cue ? "gap-3" : "gap-2", !awake && "opacity-45")}>
          {def.wide ? (
            <WideBody track={track} effect={effect} def={def} />
          ) : plugin ? (
            <PluginBody track={track} effect={effect} params={def.params} control={(p) => <ParamControl key={p.key} track={track} effect={effect} param={p} kind="plugin" />} />
          ) : (
            <>
              <div className={def.cue ? "grid grid-cols-2 gap-2 *:first:col-span-2" : "contents"}>
                {menus.map((p) => (
                  <ParamControl key={p.key} track={track} effect={effect} param={p} kind="menu" />
                ))}
              </div>
              <div className={faders ? "flex min-h-0 flex-1 justify-between" : "flex flex-wrap items-center justify-around gap-y-2"}>
                {knobs.map((p) => (
                  <ParamControl key={p.key} track={track} effect={effect} param={p} kind={faders ? "fader" : single ? "big" : "knob"} />
                ))}
              </div>
              {def.cue && (
                <button type="button" title="Adds a stop to the automation, on the next beat while the song plays. The sound comes back on a bar line." onClick={() => stopHere(track, effect)} className="h-8 shrink-0 rounded-lg bg-background-quaternary text-[13px] font-semibold hover:bg-background-glass-thick">
                  Stop at the playhead
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
