import { useState, type DragEvent } from "react";
import type { StudioFolder } from "@runo/shared";
import type { MenuItemSpec } from "@/components/ui/menu";
import { say } from "../actions";
import { pathTo, useLibraryActions } from "./use-folders";

const itemDrag = "application/x-runo-studio-item";
export type Moved = { kind: "project" | "folder"; id: string };

export const dragItem = (item: Moved) => ({
  draggable: true,
  onDragStart: (e: DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.setData(itemDrag, JSON.stringify(item));
    e.dataTransfer.effectAllowed = "move";
  },
});

export function useMove() {
  const { place, changeFolder } = useLibraryActions();
  return ({ kind, id }: Moved, to: string) => {
    if (id === to) return;
    if (kind === "project") place.mutate({ id, folderId: to }, { onError: say });
    else changeFolder.mutate({ id, parentId: to }, { onError: say });
  };
}

export function useDropOn(to: string) {
  const [over, setOver] = useState(false);
  const move = useMove();
  const mine = (e: DragEvent) => e.dataTransfer.types.includes(itemDrag);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!mine(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false),
      onDrop: (e: DragEvent) => {
        if (!mine(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        move(JSON.parse(e.dataTransfer.getData(itemDrag)) as Moved, to);
      },
    },
  };
}

const named = (folders: StudioFolder[], among: StudioFolder[]) => [
  { id: "", label: "Studio" },
  ...among.map((f) => ({ id: f.id, label: pathTo(folders, f.id).map((up) => up.name).join(" / ") })).sort((a, b) => a.label.localeCompare(b.label)),
];

export const placesFor = (folders: StudioFolder[]) => named(folders, folders);

export function moveItems(folders: StudioFolder[], item: Moved, now: string, move: (item: Moved, to: string) => void): MenuItemSpec {
  const fits = folders.filter((f) => (item.kind === "project" || f.kind === "folder") && !pathTo(folders, f.id).some((up) => up.id === item.id));
  const places = named(folders, fits);
  return { type: "submenu", label: "Move to", disabled: places.length < 2, items: places.map((p) => ({ label: p.label, disabled: p.id === now, onClick: () => move(item, p.id) })) };
}
