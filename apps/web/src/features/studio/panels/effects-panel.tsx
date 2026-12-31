import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Power, Trash2 } from "lucide-react";
import type { StudioPreset, StudioTrack } from "@runo/shared";
import { cn } from "@/lib/cn";
import { filled } from "@/lib/color";
import { applyPreset } from "../actions";
import { LineSlider } from "../controls";
import { newEffect } from "../engine/effects";
import { presetGroupFor, usePresets } from "../presets";
import { useStudio } from "../studio-store";
import { TypeIn } from "../type-in";
import { Browser } from "./browser";
import { EffectCard } from "./effect-card";
import { MatchStrip } from "./match-strip";
import { useEffectItems } from "./plugin-items";
import { PresetBrowser } from "./preset-browser";
import { PresetDialog } from "./preset-dialog";
import { PresetLink } from "./preset-link";
import { StripControls } from "./strip-controls";

export function EffectsPanel({ track }: { track: StudioTrack }) {
  const [open, setOpen] = useState<"effects" | "presets" | "save" | StudioPreset | null>(null);
  const [link, setLink] = useState<StudioPreset | null>(null);
  const presets = usePresets();
  const { editTrack } = useStudio.getState();
  const any = track.effects.length > 0;
  const at = presets.findIndex((p) => p.name === track.presetName);
  const home = presets[at]?.group ?? presetGroupFor(track);
  const first = presets.findIndex((p) => p.group === home);
  const step = (by: number) => applyPreset(track.id, presets[(at < 0 ? first + Math.min(by, 0) : at + by) % presets.length] ?? presets[presets.length - 1] ?? null);
  const add = (type: string) => editTrack(track.id, (t) => ({ ...t, effects: [...t.effects, newEffect(type)], effectsOn: true }));
  const choices = useEffectItems(add);
  const share = (preset: StudioPreset) => {
    setOpen(null);
    setLink(preset);
  };
  const percent = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className="flex h-full min-w-0 max-md:flex-col max-md:overflow-y-auto">
      <div className="flex w-64 shrink-0 flex-col items-center gap-3 overflow-y-auto p-3 max-md:w-full max-md:overflow-visible">
        <div className="flex w-full items-start justify-between">
          <button type="button" aria-pressed={track.effectsOn} aria-label="Effects on" title={track.effectsOn ? "Turn the effects off" : "Turn the effects on"} disabled={!any} onClick={() => editTrack(track.id, { effectsOn: !track.effectsOn })} className={cn("flex size-8 items-center justify-center rounded-full disabled:opacity-40", any && track.effectsOn ? "bg-foreground-primary text-ink-50" : "bg-background-glass-thick text-foreground-tertiary")}>
            <Power size={15} strokeWidth={2.25} />
          </button>
          <button type="button" aria-label="Browse presets" onClick={() => setOpen("presets")} className={cn("flex size-18 items-center max-md:hidden justify-center rounded-md font-display text-xl font-bold", !any && "bg-background-tertiary text-foreground-tertiary")} style={any ? filled(track.color) : undefined}>
            FX
          </button>
          <button type="button" aria-label="Remove all effects" title="Remove all effects" disabled={!any} onClick={() => applyPreset(track.id, null)} className="flex size-8 items-center justify-center rounded-full text-foreground-tertiary hover:text-foreground-primary disabled:opacity-40">
            <Trash2 size={15} />
          </button>
        </div>
        <div className="flex h-9 w-full shrink-0 items-center rounded-lg bg-background-tertiary">
          <button type="button" aria-label="Previous preset" onClick={() => step(-1)} className="flex h-full w-9 shrink-0 items-center justify-center rounded-l-lg text-foreground-secondary hover:bg-background-glass-thick">
            <ChevronLeft size={16} />
          </button>
          <button type="button" title={track.presetName || undefined} onClick={() => setOpen("presets")} className="h-full min-w-0 flex-1 truncate text-[13px] font-semibold hover:bg-background-glass-thin">
            {track.presetName || (any ? "Custom" : "None")}
          </button>
          <button type="button" aria-label="Next preset" onClick={() => step(1)} className="flex h-full w-9 shrink-0 items-center justify-center rounded-r-lg text-foreground-secondary hover:bg-background-glass-thick">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex w-full items-center justify-between gap-3">
          <span className="line-clamp-2 min-w-0 text-xs text-foreground-tertiary">{presets[at]?.blurb ?? (any ? (track.presetName ? "" : "Your own mix of effects.") : "Pick a preset or add effects one by one.")}</span>
          <button type="button" disabled={!any} onClick={() => setOpen("save")} className="h-8 shrink-0 rounded-lg bg-background-tertiary px-3.5 text-[13px] font-semibold hover:bg-background-quaternary disabled:opacity-40">
            Save
          </button>
        </div>
        <div className={cn("flex w-full flex-col gap-1.5 border-t border-border-primary pt-3", !any && "pointer-events-none opacity-40")} title="How much of the effects you hear next to the plain sound">
          <span className="flex justify-between text-[13px]">
            <span>Blend</span>
            <TypeIn label="Effects blend" min={0} max={1} value={track.blend} onChange={(blend) => editTrack(track.id, { blend }, "blend")} format={percent} className="text-foreground-secondary" />
          </span>
          <LineSlider label="Effects blend" min={0} max={1} step={0.01} reset={1} value={track.blend} onChange={(blend) => editTrack(track.id, { blend }, "blend")} format={percent} />
        </div>
        <MatchStrip track={track} />
      </div>
      <div className="my-3 flex min-w-0 flex-1 gap-2 overflow-x-auto rounded-lg max-md:mx-3 max-md:my-0 max-md:h-88 max-md:flex-none bg-background-glass-thin p-2.5">
        {track.effects.map((e, i) => (
          <EffectCard key={e.id} track={track} effect={e} index={i} />
        ))}
        <button type="button" disabled={track.effects.length >= 24} onClick={() => setOpen("effects")} className="flex h-full w-42 shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-border-primary text-[13px] font-semibold hover:bg-background-glass-thin">
          <Plus size={18} /> Add Effect
        </button>
      </div>
      <StripControls track={track} />
      <Browser open={open === "effects"} onClose={() => setOpen(null)} title="Add an effect" {...choices} />
      <PresetBrowser track={track} presets={presets} open={open === "presets"} start={home} current={presets[at]?.key} onClose={() => setOpen(null)} onSave={() => setOpen("save")} onEdit={setOpen} onShare={share} />
      {(open === "save" || (open && typeof open === "object")) && <PresetDialog track={track} mine={presets.flatMap((p) => p.saved ?? [])} edit={typeof open === "object" ? open : undefined} close={() => setOpen(typeof open === "object" ? "presets" : null)} onShare={share} />}
      {link && <PresetLink preset={link} close={() => setLink(null)} />}
    </div>
  );
}
