import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { applyPreset } from "../actions";
import { effectCategories, effectDefs, effectPresets, newEffect } from "../engine/effects";
import { LabeledSwitch } from "../transport";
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
  const at = effectPresets.findIndex((p) => p.name === track.presetName);
  const step = (by: number) => applyPreset(track.id, effectPresets[(at + by + effectPresets.length) % effectPresets.length] ?? null);
  const add = (type: string) => editTrack(track.id, (t) => ({ ...t, effects: [...t.effects, newEffect(type)], effectsOn: true }));
  return (
    <div className="flex h-full min-w-0 gap-4 p-4">
      <div className="flex w-48 shrink-0 flex-col gap-3">
        <span className="text-[11px] text-foreground-tertiary">Preset</span>
        <button type="button" onClick={() => setBrowse("presets")} className="flex min-h-20 flex-col justify-end rounded-xl p-3 text-left text-ink-50" style={{ background: track.effects.length > 0 ? track.color : "var(--color-ink-500)" }}>
          <span className="text-base leading-tight font-bold">{track.presetName || (track.effects.length > 0 ? "Your own chain" : "No effects")}</span>
          <span className="text-xs opacity-80">{effectPresets[at]?.blurb ?? "Pick a preset"}</span>
        </button>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous preset" onClick={() => step(-1)} className="flex h-8 flex-1 items-center justify-center rounded-lg bg-background-glass-thin hover:bg-background-glass-thick">
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Next preset" onClick={() => step(1)} className="flex h-8 flex-1 items-center justify-center rounded-lg bg-background-glass-thin hover:bg-background-glass-thick">
            <ChevronRight size={16} />
          </button>
        </div>
        <LabeledSwitch label="Effects on" checked={track.effectsOn} onChange={(effectsOn) => editTrack(track.id, { effectsOn })} />
        {track.effects.length > 0 && (
          <button type="button" onClick={() => applyPreset(track.id, null)} className="self-start text-xs text-foreground-tertiary hover:text-foreground-primary">
            Remove all
          </button>
        )}
      </div>
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
        {track.effects.map((e, i) => (
          <EffectCard key={e.id} track={track} effect={e} index={i} />
        ))}
        <button type="button" disabled={track.effects.length >= 24} onClick={() => setBrowse("effects")} className="flex h-full w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-secondary text-sm font-medium text-foreground-secondary hover:border-accent-brand hover:text-foreground-primary">
          <Plus size={20} /> Add effect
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
