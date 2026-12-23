import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Power, Search, Trash2 } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { applyPreset } from "../actions";
import { effectCategories, effectDefs, effectPresets, newEffect } from "../engine/effects";
import { useStudio } from "../studio-store";
import { EffectCard } from "./effect-card";
import { StripControls } from "./strip-controls";

type Item = { key: string; name: string; blurb: string; group: string; pick: () => void };

export function Browser({ open, onClose, title, groups, items, current }: { open: boolean; onClose: () => void; title: string; groups: string[]; items: Item[]; current?: string }) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("All");
  const words = search.trim().toLowerCase();
  const shown = items.filter((i) => (group === "All" || i.group === group) && (!words || `${i.name} ${i.blurb} ${i.group}`.toLowerCase().includes(words)));
  return (
    <DialogShell open={open} onOpenChange={(o) => !o && onClose()} label={title} className="h-[34rem] max-w-3xl rounded-2xl border border-border-primary">
      <div className="flex items-center gap-4 border-b border-border-primary p-4">
        <h2 className="font-display text-xl font-bold">{title}</h2>
        <label className="flex h-9 flex-1 items-center gap-2 rounded-full bg-background-glass-thin px-3">
          <Search size={15} className="text-foreground-tertiary" />
          <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="w-full bg-transparent text-sm outline-none" />
        </label>
        <DialogClose className="size-9" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-44 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border-primary p-2">
          {["All", ...groups].map((g) => (
            <button key={g} type="button" onClick={() => setGroup(g)} className={cn("rounded-lg px-3 py-2 text-left text-sm", g === group ? "bg-background-glass-thick font-medium" : "text-foreground-secondary hover:bg-background-glass-thin")}>
              {g}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-1 overflow-y-auto p-2">
          {shown.map((i) => (
            <button
              key={i.key}
              type="button"
              onClick={() => {
                i.pick();
                onClose();
              }}
              className={cn("flex flex-col rounded-lg px-3 py-2.5 text-left hover:bg-background-glass-thick", i.key === current && "bg-accent-brand/15")}
            >
              <span className="text-sm font-medium">{i.name}</span>
              <span className="text-xs text-foreground-tertiary">{i.blurb}</span>
            </button>
          ))}
          {shown.length === 0 && <span className="col-span-2 py-10 text-center text-sm text-foreground-tertiary">Nothing matches that</span>}
        </div>
      </div>
    </DialogShell>
  );
}

export function EffectsPanel({ track }: { track: StudioTrack }) {
  const [browse, setBrowse] = useState<"effects" | "presets" | null>(null);
  const { editTrack } = useStudio.getState();
  const any = track.effects.length > 0;
  const at = effectPresets.findIndex((p) => p.name === track.presetName);
  const step = (by: number) => applyPreset(track.id, effectPresets[(at + by + effectPresets.length) % effectPresets.length] ?? null);
  const add = (type: string) => editTrack(track.id, (t) => ({ ...t, effects: [...t.effects, newEffect(type)], effectsOn: true }));
  return (
    <div className="flex h-full min-w-0">
      <div className="flex w-64 shrink-0 flex-col items-center gap-3 p-3">
        <div className="flex w-full items-center justify-between">
          <button type="button" aria-pressed={track.effectsOn} aria-label="Effects on" title={track.effectsOn ? "Turn the effects off" : "Turn the effects on"} disabled={!any} onClick={() => editTrack(track.id, { effectsOn: !track.effectsOn })} className={cn("flex size-8 items-center justify-center rounded-full disabled:opacity-40", any && track.effectsOn ? "bg-foreground-primary text-ink-50" : "bg-background-glass-thick text-foreground-tertiary")}>
            <Power size={15} strokeWidth={2.25} />
          </button>
          <button type="button" aria-label="Remove all effects" title="Remove all effects" disabled={!any} onClick={() => applyPreset(track.id, null)} className="flex size-8 items-center justify-center rounded-full text-foreground-tertiary hover:text-foreground-primary disabled:opacity-40">
            <Trash2 size={15} />
          </button>
        </div>
        <button type="button" aria-label="Browse presets" onClick={() => setBrowse("presets")} className={cn("flex size-18 items-center justify-center rounded-md font-display text-xl font-bold", any ? "text-ink-50" : "bg-background-tertiary text-foreground-tertiary")} style={any ? { background: track.color } : undefined}>
          FX
        </button>
        <div className="flex h-9 w-full items-center rounded-lg bg-background-tertiary">
          <button type="button" aria-label="Previous preset" onClick={() => step(-1)} className="flex h-full w-9 shrink-0 items-center justify-center rounded-l-lg text-foreground-secondary hover:bg-background-glass-thick">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={() => setBrowse("presets")} className="h-full min-w-0 flex-1 truncate text-[13px] font-semibold hover:bg-background-glass-thin">
            {track.presetName || (any ? "Custom" : "None")}
          </button>
          <button type="button" aria-label="Next preset" onClick={() => step(1)} className="flex h-full w-9 shrink-0 items-center justify-center rounded-r-lg text-foreground-secondary hover:bg-background-glass-thick">
            <ChevronRight size={16} />
          </button>
        </div>
        <span className="text-center text-xs text-foreground-tertiary">{effectPresets[at]?.blurb ?? (any ? "Your own mix of effects." : "Pick a preset or add effects one by one.")}</span>
      </div>
      <div className="my-3 flex min-w-0 flex-1 gap-2 overflow-x-auto rounded-lg bg-background-glass-thin p-2.5">
        {track.effects.map((e, i) => (
          <EffectCard key={e.id} track={track} effect={e} index={i} />
        ))}
        <button type="button" disabled={track.effects.length >= 24} onClick={() => setBrowse("effects")} className="flex h-full w-42 shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-border-primary text-[13px] font-semibold hover:bg-background-glass-thin">
          <Plus size={18} /> Add Effect
        </button>
      </div>
      <StripControls track={track} />
      <Browser open={browse === "effects"} onClose={() => setBrowse(null)} title="Add an effect" groups={effectCategories} items={effectDefs.map((d) => ({ key: d.type, name: d.name, blurb: d.blurb, group: d.category, pick: () => add(d.type) }))} />
      <Browser
        open={browse === "presets"}
        onClose={() => setBrowse(null)}
        title="Effect presets"
        current={track.presetName}
        groups={[...new Set(effectPresets.map((p) => p.category))]}
        items={effectPresets.map((p) => ({ key: p.name, name: p.name, blurb: p.blurb, group: p.category, pick: () => applyPreset(track.id, p) }))}
      />
    </div>
  );
}
