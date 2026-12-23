import { ChevronsLeftRight, GripVertical, Power, X } from "lucide-react";
import type { StudioEffect, StudioTrack } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { Knob } from "../controls";
import { effectDef, formatParam } from "../engine/effects";
import type { FxParam } from "../engine/fx-core";
import { useStudio } from "../studio-store";

export const effectDrag = "application/x-runo-effect";

function Fader({ param, value, onChange, color }: { param: FxParam; value: number; onChange: (v: number) => void; color: string }) {
  return (
    <label className="flex h-full flex-col items-center gap-1" title={`${param.label}: ${formatParam(param, value)}`}>
      <span className="text-[10px] text-foreground-secondary tabular-nums">{value > 0 ? "+" : ""}{value.toFixed(0)}</span>
      <input
        type="range"
        aria-label={param.label}
        min={param.min}
        max={param.max}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(param.value)}
        className="min-h-0 w-5 flex-1 cursor-ns-resize [direction:rtl] [writing-mode:vertical-lr]"
        style={{ accentColor: color }}
      />
      <span className="text-[10px] text-foreground-tertiary">{param.label}</span>
    </label>
  );
}

export function EffectCard({ track, effect, index }: { track: StudioTrack; effect: StudioEffect; index: number }) {
  const def = effectDef(effect.type);
  const { editTrack } = useStudio.getState();
  const patch = (change: Partial<StudioEffect>, key?: string) => editTrack(track.id, (t) => ({ ...t, effects: t.effects.map((e) => (e.id === effect.id ? { ...e, ...change } : e)) }), key);
  const setParam = (key: string, value: number) => patch({ params: { ...effect.params, [key]: value } }, `fx${effect.id}${key}`);
  const collapse = (all: boolean) => (all ? editTrack(track.id, (t) => ({ ...t, effects: t.effects.map((e) => ({ ...e, collapsed: !effect.collapsed })) })) : patch({ collapsed: !effect.collapsed }));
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
  if (!def) return null;
  const knobs = def.params.filter((p) => !p.options);
  const menus = def.params.filter((p) => p.options);
  const faders = effect.type === "graphic";
  const single = knobs.length === 1;
  return (
    <div
      onDragOver={(e) => e.dataTransfer.types.includes(effectDrag) && e.preventDefault()}
      onDrop={drop}
      className={cn("flex h-full shrink-0 flex-col rounded-xl bg-background-tertiary", effect.collapsed ? "w-11 items-center" : single && menus.length === 0 ? "w-40" : "")}
      style={effect.collapsed || single ? undefined : { width: faders ? 340 : Math.max(200, Math.ceil(knobs.length / 2) * 74 + 28) }}
    >
      <div className={cn("flex items-center gap-1 px-2 py-2", effect.collapsed && "flex-col px-0")}>
        <button type="button" aria-label={effect.on ? "Turn off" : "Turn on"} title={effect.on ? "Turn off" : "Turn on"} onClick={() => patch({ on: !effect.on })} className={cn("flex size-6 items-center justify-center rounded-md", effect.on ? "text-ink-50" : "bg-background-glass-thick text-foreground-tertiary")} style={effect.on ? { background: track.color } : undefined}>
          <Power size={13} strokeWidth={2.5} />
        </button>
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
        <div className={cn("flex min-h-0 flex-1 flex-col justify-center gap-2 px-3 pb-3", !effect.on && "opacity-45")}>
          {menus.map((p) => (
            <Select key={p.key} ariaLabel={p.label} size="sm" className="h-7 px-3" value={String(Math.round(effect.params[p.key] ?? p.value))} options={(p.options ?? []).map((label, i) => ({ value: String(i), label }))} onChange={(v) => setParam(p.key, Number(v))} />
          ))}
          {faders ? (
            <div className="flex min-h-0 flex-1 justify-between">
              {knobs.map((p) => (
                <Fader key={p.key} param={p} value={effect.params[p.key] ?? p.value} onChange={(v) => setParam(p.key, v)} color={track.color} />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-around gap-y-2">
              {knobs.map((p) => (
                <Knob
                  key={p.key}
                  label={p.label}
                  value={effect.params[p.key] ?? p.value}
                  min={p.min}
                  max={p.max}
                  log={p.log}
                  reset={p.value}
                  center={p.min < 0 && p.max > 0 ? 0 : undefined}
                  step={p.unit === "st" ? 1 : undefined}
                  size={single ? 92 : 42}
                  color={track.color}
                  onChange={(v) => setParam(p.key, v)}
                  format={(v) => formatParam(p, v)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
