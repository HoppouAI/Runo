import { memo } from "react";
import { ChevronDown, Drum, Grid3x3, MicVocal, MoreHorizontal, Piano } from "lucide-react";
import type { StudioTrack, StudioTrackType } from "@runo/shared";
import { ContextMenu, ContextMenuPopup, Menu } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/use-mobile";
import { PanKnob, VolumeSlider } from "../controls";
import { player } from "../engine/player";
import { useAutomationTargets, useEffectPicker } from "../keyframes";
import { OthersOnTrack } from "../people/on-timeline";
import { useStudio } from "../studio-store";
import { automationOptions, automationTarget } from "./automation";
import { NameField, Toggle } from "./head-parts";
import { trackMenu, useRenaming } from "./track-menu";
import { headWidth, rowHeight } from "./view";

export const trackIcons: Record<StudioTrackType, typeof Drum> = { audio: MicVocal, instrument: Piano, drums: Drum, sampler: Grid3x3 };

export const TrackHead = memo(function TrackHead({ track, index, selected, automation }: { track: StudioTrack; index: number; selected: boolean; automation: boolean }) {
  const renaming = useRenaming((s) => s.id === track.id);
  const setRenaming = (on: boolean) => useRenaming.setState({ id: on ? track.id : "" });
  const target = useAutomationTargets((s) => automationTarget(track, s.targets));
  const Icon = trackIcons[track.type];
  const edit = (patch: Partial<StudioTrack>, key?: string) => useStudio.getState().editTrack(track.id, patch, key);
  const active = track.effects.length > 0;
  const mobile = useIsMobile();
  const levels = [() => player.strip(track.id)?.level() ?? 0];
  const openEffects = () => {
    const { selectTrack, set } = useStudio.getState();
    selectTrack(track.id);
    set({ bottom: "effects" });
  };
  const collapse = (all: boolean) => {
    if (!all) return edit({ collapsed: !track.collapsed });
    useStudio.getState().edit((doc) => ({ ...doc, tracks: doc.tracks.map((t) => ({ ...t, collapsed: !track.collapsed })) }));
  };
  const buttons = (
    <>
      <Toggle on={track.mute} label="Mute" letter="M" tone="bg-accent-warning text-ink-50" onClick={() => edit({ mute: !track.mute })} />
      <Toggle on={track.solo} label="Solo" letter="S" tone="bg-accent-blue text-ink-50" onClick={() => edit({ solo: !track.solo })} />
      <Menu
        align="start"
        trigger={
          <button type="button" aria-label="Track menu" className="flex size-6 items-center justify-center rounded-md text-foreground-tertiary hover:bg-background-glass-thick hover:text-foreground-primary">
            <MoreHorizontal size={16} />
          </button>
        }
        items={trackMenu(track)}
      />
    </>
  );
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={
          <div
            onPointerDown={() => useStudio.getState().selectTrack(track.id)}
            className={cn("sticky left-0 z-10 flex shrink-0 flex-col justify-center gap-1.5 border-r border-b border-border-primary px-2.5 data-popup-open:z-11 max-md:px-1.5", track.groupId && "pl-5.5 max-md:pl-4.5")}
            style={{ width: headWidth, height: rowHeight(track.collapsed), background: selected ? `color-mix(in srgb, ${track.color} 20%, var(--color-background-secondary))` : "var(--color-background-secondary)", boxShadow: track.groupId ? `inset 12px 0 0 var(--color-background-tertiary), inset 15px 0 0 ${track.color}` : `inset 3px 0 0 ${track.color}` }}
          />
        }
      >
      <OthersOnTrack trackId={track.id} />
      <div className="flex items-center gap-1.5 pl-1">
        <Icon size={16} strokeWidth={2} className="shrink-0" style={{ color: track.color }} />
        <span className="font-mono text-[11px] text-foreground-tertiary tabular-nums max-md:hidden">{String(index + 1).padStart(2, "0")}</span>
        <NameField name={track.name} renaming={renaming} setRenaming={setRenaming} onName={(name) => edit({ name })} />
        {(!mobile || track.collapsed) && buttons}
      </div>
      {!track.collapsed && (
        <div className="flex items-center gap-2 pl-1">
          {automation ? (
            <Select ariaLabel="What to automate" size="sm" className="h-7 min-w-0 flex-1 px-3" value={target} options={automationOptions(track)} onChange={(key) => (key === "add" ? useEffectPicker.setState({ trackId: track.id, spans: [] }) : useAutomationTargets.getState().choose(track.id, key))} />
          ) : mobile ? (
            <span className="flex flex-1 items-center gap-1">{buttons}</span>
          ) : (
            <>
              <button
                type="button"
                onClick={openEffects}
                title={active ? track.presetName || "Effects" : "Add effects"}
                className={cn("h-6 max-w-22 shrink-0 truncate rounded-full px-2.5 text-[11px] font-semibold", active && track.effectsOn ? "text-ink-50" : "text-foreground-secondary glass-border hover:bg-background-glass-thin")}
                style={active && track.effectsOn ? { background: track.color } : undefined}
              >
                {active ? track.presetName || "FX" : "+FX"}
              </button>
              <VolumeSlider label={`${track.name} volume`} value={track.volume} meters={levels} onChange={(volume) => edit({ volume }, "volume")} className="mx-1 min-w-0 flex-1" />
              <PanKnob value={track.pan} onChange={(pan) => edit({ pan }, "pan")} />
            </>
          )}
          <button type="button" aria-label="Collapse track" title="Collapse (Alt+click for all)" onClick={(e) => collapse(e.altKey)} className="flex size-5 max-md:hidden shrink-0 items-center justify-center rounded text-foreground-tertiary hover:text-foreground-primary">
            <ChevronDown size={14} className="rotate-180" />
          </button>
        </div>
      )}
      {track.collapsed && (
        <button type="button" aria-label="Expand track" title="Expand (Alt+click for all)" onClick={(e) => collapse(e.altKey)} className="absolute bottom-0 left-1/2 flex h-3 w-8 -translate-x-1/2 items-center justify-center text-foreground-tertiary hover:text-foreground-primary">
          <ChevronDown size={12} />
        </button>
      )}
      </ContextMenu.Trigger>
      <ContextMenuPopup items={trackMenu(track)} />
    </ContextMenu.Root>
  );
});
