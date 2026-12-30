import { memo, useRef } from "react";
import { ArrowDown, ArrowUp, ChevronDown, FolderPlus, FolderX, Headphones, MoreHorizontal, Pencil, Shapes, VolumeX } from "lucide-react";
import { maxFolderDepth, type StudioGroup, type StudioTrack } from "@runo/shared";
import { ContextMenu, ContextMenuPopup, Menu, type MenuItemSpec } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/use-mobile";
import { VolumeSlider } from "../controls";
import { dropRow, editGroup, foldersAbove, maxFolders, moveRow } from "../groups";
import { useStudio } from "../studio-store";
import { NameField, Toggle } from "./head-parts";
import { inView } from "./region-view";
import { FolderIcon, FolderLook, useFolderLook } from "./folder-look";
import { dragRow, useRowDrag } from "./row-drag";
import { addFolder, folderItems, useRenaming } from "./track-menu";
import { groupHeight, headWidth, indentOf, useView } from "./view";

function groupMenu(group: StudioGroup): MenuItemSpec[] {
  const { doc, edit, look } = useStudio.getState();
  const patch = (next: Partial<StudioGroup>) => look((doc) => editGroup(doc, group.id, next));
  return [
    { label: "Rename", icon: <Pencil />, onClick: () => setTimeout(() => useRenaming.setState({ id: group.id }), 60) },
    { label: "Icon and Color", icon: <Shapes />, onClick: () => setTimeout(() => useFolderLook.setState({ id: group.id }), 60) },
    { label: "New Folder Inside", icon: <FolderPlus />, disabled: foldersAbove(doc, group.id).length >= maxFolderDepth || doc.groups.length >= maxFolders, onClick: () => addFolder({ parentId: group.id }) },
    { type: "separator" },
    { label: group.mute ? "Unmute" : "Mute", icon: <VolumeX />, onClick: () => patch({ mute: !group.mute }) },
    { label: group.solo ? "Unsolo" : "Solo", icon: <Headphones />, onClick: () => patch({ solo: !group.solo }) },
    { label: "Move Up", icon: <ArrowUp />, onClick: () => edit((doc) => moveRow(doc, group.id, -1)) },
    { label: "Move Down", icon: <ArrowDown />, onClick: () => edit((doc) => moveRow(doc, group.id, 1)) },
    ...folderItems(group.id, group.parentId),
    { type: "separator" },
    { label: "Remove Folder, Keep Tracks", icon: <FolderX />, onClick: () => edit((doc) => dropRow(doc, group.id)) },
  ];
}

export const GroupRow = memo(function GroupRow({ group, tracks, depth, pxPerBeat, width }: { group: StudioGroup; tracks: StudioTrack[]; depth: number; pxPerBeat: number; width: number }) {
  const left = useView((s) => s.left);
  const view = useView((s) => s.width);
  const mobile = useIsMobile();
  const renaming = useRenaming((s) => s.id === group.id);
  const patch = (next: Partial<StudioGroup>, key?: string) => useStudio.getState().edit((doc) => editGroup(doc, group.id, next), key && `${key}:${group.id}`);
  const look = (next: Partial<StudioGroup>) => useStudio.getState().look((doc) => editGroup(doc, group.id, next));
  const head = useRef<HTMLDivElement>(null);
  const dragged = useRowDrag((s) => s.id === group.id);
  const into = useRowDrag((s) => s.mark?.into === group.id);
  const pick = () => useFolderLook.setState((s) => ({ id: s.id === group.id ? "" : group.id }));
  const bar = (groupHeight - 10) / Math.max(1, tracks.length);
  return (
    <div className="relative flex">
      <ContextMenu.Root>
        <ContextMenu.Trigger render={<div ref={head} data-grip="1" data-spot={`head ${group.id}`} onPointerDown={(e) => dragRow(e, group.id)} className={cn("sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-b border-border-primary bg-background-tertiary pr-2 max-md:gap-0.5 max-md:pr-1 data-popup-open:z-11 has-data-held:z-21", dragged && "opacity-50", into && "bg-background-quaternary ring-2 ring-accent-brand ring-inset")} style={{ width: headWidth, height: groupHeight, paddingLeft: indentOf(depth) + (mobile ? 2 : 8) }} />}>
          <button type="button" aria-expanded={!group.collapsed} aria-label={group.collapsed ? "Show the tracks" : "Hide the tracks"} title={group.collapsed ? "Show the tracks" : "Hide the tracks"} onClick={() => look({ collapsed: !group.collapsed })} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary max-md:w-7.5 max-md:gap-0.5">
            <ChevronDown size={mobile ? 11 : 15} className={cn("shrink-0 transition-transform", group.collapsed && "-rotate-90")} />
            {mobile && <FolderIcon group={group} />}
          </button>
          {!mobile && (
            <button type="button" aria-label="Folder icon and color" title="Change the icon and color" onPointerDown={(e) => e.stopPropagation()} onClick={pick} className="-ml-1 flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-background-glass-thick">
              <FolderIcon group={group} size={16} />
            </button>
          )}
          <NameField name={group.name} renaming={renaming} className="font-semibold" setRenaming={(on) => useRenaming.setState({ id: on ? group.id : "" })} onName={(name) => patch({ name })} />
          <VolumeSlider label={`${group.name} volume`} value={group.volume} onChange={(volume) => patch({ volume }, "volume")} className="w-11 shrink-0 max-md:hidden" />
          <span className={cn("flex", !group.mute && "max-md:hidden")}>
            <Toggle on={group.mute} label="Mute folder" letter="M" tone="bg-accent-warning text-ink-50" onClick={() => look({ mute: !group.mute })} />
          </span>
          <span className="flex max-md:hidden">
            <Toggle on={group.solo} label="Solo folder" letter="S" tone="bg-accent-blue text-ink-50" onClick={() => look({ solo: !group.solo })} />
          </span>
          <Menu
            align="start"
            trigger={
              <button type="button" aria-label="Folder menu" className="flex size-6 shrink-0 items-center justify-center rounded-md text-foreground-tertiary hover:bg-background-glass-thick hover:text-foreground-primary">
                <MoreHorizontal size={16} />
              </button>
            }
            items={() => groupMenu(group)}
          />
        </ContextMenu.Trigger>
        <ContextMenuPopup items={() => groupMenu(group)} />
      </ContextMenu.Root>
      <FolderLook group={group} anchor={head} onChange={patch} />
      <div data-empty="1" data-spot={`lane ${group.id}`} data-beats="1" className={cn("relative z-1 shrink-0 border-b border-border-primary bg-background-glass-thin", group.mute && "opacity-45")} style={{ width, height: groupHeight }}>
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
