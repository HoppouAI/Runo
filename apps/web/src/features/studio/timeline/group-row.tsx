import { memo } from "react";
import { ArrowDown, ArrowUp, ChevronDown, FolderClosed, FolderOpen, Headphones, MoreHorizontal, Pencil, Ungroup, VolumeX } from "lucide-react";
import type { StudioGroup, StudioTrack } from "@runo/shared";
import { ContextMenu, ContextMenuPopup, Menu, type MenuItemSpec } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { VolumeSlider } from "../controls";
import { editGroup, moveGroup, ungroup } from "../groups";
import { useStudio } from "../studio-store";
import { NameField, Toggle } from "./head-parts";
import { inView } from "./region-view";
import { useRenaming } from "./track-menu";
import { groupHeight, headWidth, useView } from "./view";

function groupMenu(group: StudioGroup): MenuItemSpec[] {
  const { edit } = useStudio.getState();
  const patch = (next: Partial<StudioGroup>) => edit((doc) => editGroup(doc, group.id, next));
  return [
    { label: "Rename", icon: <Pencil />, onClick: () => setTimeout(() => useRenaming.setState({ id: group.id }), 60) },
    { type: "separator" },
    { label: group.mute ? "Unmute" : "Mute", icon: <VolumeX />, onClick: () => patch({ mute: !group.mute }) },
    { label: group.solo ? "Unsolo" : "Solo", icon: <Headphones />, onClick: () => patch({ solo: !group.solo }) },
    { label: "Move Up", icon: <ArrowUp />, onClick: () => edit((doc) => moveGroup(doc, group.id, -1)) },
    { label: "Move Down", icon: <ArrowDown />, onClick: () => edit((doc) => moveGroup(doc, group.id, 1)) },
    { type: "separator" },
    { label: "Ungroup Tracks", icon: <Ungroup />, onClick: () => edit((doc) => ungroup(doc, group.id)) },
  ];
}

export const GroupRow = memo(function GroupRow({ group, tracks, pxPerBeat, width }: { group: StudioGroup; tracks: StudioTrack[]; pxPerBeat: number; width: number }) {
  const left = useView((s) => s.left);
  const view = useView((s) => s.width);
  const renaming = useRenaming((s) => s.id === group.id);
  const patch = (next: Partial<StudioGroup>, key?: string) => useStudio.getState().edit((doc) => editGroup(doc, group.id, next), key && `${key}:${group.id}`);
  const Folder = group.collapsed ? FolderClosed : FolderOpen;
  const bar = (groupHeight - 10) / Math.max(1, tracks.length);
  return (
    <div className="relative flex">
      <ContextMenu.Root>
        <ContextMenu.Trigger render={<div className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 border-r border-b border-border-primary bg-background-tertiary px-2 max-md:gap-0.5 max-md:px-1 data-popup-open:z-11 has-data-held:z-21" style={{ width: headWidth, height: groupHeight }} />}>
          <button type="button" aria-expanded={!group.collapsed} aria-label={group.collapsed ? "Show the tracks" : "Hide the tracks"} title={group.collapsed ? "Show the tracks" : "Hide the tracks"} onClick={() => patch({ collapsed: !group.collapsed })} className="flex size-6 shrink-0 items-center justify-center rounded-md text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary">
            <ChevronDown size={15} className={cn("transition-transform", group.collapsed && "-rotate-90")} />
          </button>
          <Folder size={15} strokeWidth={2} className="shrink-0 text-foreground-tertiary max-md:hidden" />
          <NameField name={group.name} renaming={renaming} className="font-semibold" setRenaming={(on) => useRenaming.setState({ id: on ? group.id : "" })} onName={(name) => patch({ name })} />
          <VolumeSlider label={`${group.name} volume`} value={group.volume} onChange={(volume) => patch({ volume }, "volume")} className="w-16 shrink-0 max-md:hidden" />
          <Toggle on={group.mute} label="Mute group" letter="M" tone="bg-accent-warning text-ink-50" onClick={() => patch({ mute: !group.mute })} />
          <span className="flex max-md:hidden">
            <Toggle on={group.solo} label="Solo group" letter="S" tone="bg-accent-blue text-ink-50" onClick={() => patch({ solo: !group.solo })} />
          </span>
          <Menu
            align="start"
            trigger={
              <button type="button" aria-label="Group menu" className="flex size-6 shrink-0 items-center justify-center rounded-md text-foreground-tertiary hover:bg-background-glass-thick hover:text-foreground-primary">
                <MoreHorizontal size={16} />
              </button>
            }
            items={groupMenu(group)}
          />
        </ContextMenu.Trigger>
        <ContextMenuPopup items={groupMenu(group)} />
      </ContextMenu.Root>
      <div data-empty="1" className={cn("relative z-1 shrink-0 border-b border-border-primary bg-background-glass-thin", group.mute && "opacity-45")} style={{ width, height: groupHeight }}>
        {group.collapsed &&
          tracks.flatMap((t, row) =>
            t.regions
              .filter((r) => inView(r, left, view, pxPerBeat))
              .map((r) => <span key={r.id} className="pointer-events-none absolute rounded-[2px]" style={{ left: r.start * pxPerBeat, width: Math.max(2, r.length * pxPerBeat - 1), top: 5 + row * bar, height: Math.max(1, bar - 1), background: t.color, opacity: t.mute ? 0.35 : 0.8 }} />),
          )}
      </div>
    </div>
  );
});
