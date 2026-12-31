import { ArrowDown, ArrowUp, AudioLines, ClipboardPaste, Copy, Download, FolderInput, FolderMinus, FolderOpen, FolderPlus, Headphones, Layers, MicVocal, MousePointer2, Palette, Pencil, Plus, SlidersHorizontal, Trash2, VolumeX, Waves } from "lucide-react";
import { create } from "zustand";
import { studioColors, type StudioTrack } from "@runo/shared";
import type { MenuItemSpec } from "@/components/ui/menu";
import { pickAudio, snapBeat } from "../actions";
import { exportFormats } from "../export-format";
import { exportTrack } from "../exports";
import { canWrap, editGroup, foldersFor, newFolder, place, takeOut } from "../groups";
import { coverItems } from "../make/open";
import { openMatch, useMatch } from "../match-effects";
import { newRegion, uid } from "../model";
import { remakeable } from "../remake";
import { openReverbDialog } from "../reverb-dialog";
import { splittable, useSplitDialog } from "../splits";
import { useStudio } from "../studio-store";
import { openVoiceDialog } from "../voice-dialog";
import { FolderIcon } from "./folder-look";

const colorNames = ["Purple", "Blue", "Teal", "Green", "Yellow", "Orange", "Red"];

export const useRenaming = create<{ id: string }>(() => ({ id: "" }));

export function addRegionAt(track: StudioTrack, beat: number) {
  const { doc, addRegion, set } = useStudio.getState();
  const bar = doc.beatsPerBar;
  const start = Math.floor(beat / bar) * bar;
  addRegion(track.id, track.type === "drums" ? newRegion({ kind: "pattern", name: "A", start, length: bar, pattern: "A" }) : newRegion({ kind: "midi", name: track.name, start, length: bar }));
  set({ bottom: track.type === "drums" ? "drums" : "midi" });
}

export function addFolder(where: { parentId?: string; around?: string } = {}) {
  const id = uid();
  const { edit, look } = useStudio.getState();
  edit((doc) => newFolder(doc, { id, ...where }), `folder${id}`);
  look((doc) => editGroup(doc, where.parentId ?? "", { collapsed: false }), `folder${id}`);
  if (useStudio.getState().doc.groups.some((g) => g.id === id)) setTimeout(() => useRenaming.setState({ id }), 60);
}

export function folderItems(id: string, parentId: string): MenuItemSpec[] {
  const { doc, edit } = useStudio.getState();
  const others = foldersFor(doc, id);
  const start: MenuItemSpec = { label: "New Folder", icon: <FolderPlus />, disabled: !canWrap(doc, id), onClick: () => addFolder({ around: id }) };
  return [
    others.length > 0 ? { type: "submenu", label: "Move to Folder", icon: <FolderInput />, items: [start, { type: "separator" }, ...others.map(({ group, path }) => ({ label: path, icon: <FolderIcon group={{ ...group, collapsed: true }} />, onClick: () => edit((d) => place(d, id, { parentId: group.id })) }))] } : { ...start, label: "Put in New Folder" },
    ...(parentId ? [{ label: "Take Out of Folder", icon: <FolderMinus />, onClick: () => edit((d) => takeOut(d, id)) }] : []),
  ];
}

export function trackMenu(track: StudioTrack): MenuItemSpec[] {
  const s = useStudio.getState;
  const swatch = (color: string) => <span className="block size-3.5 rounded-full" style={{ background: color }} />;
  return [
    { label: "Rename", icon: <Pencil />, onClick: () => setTimeout(() => useRenaming.setState({ id: track.id }), 60) },
    { type: "submenu", label: "Change Color", icon: <Palette />, items: studioColors.map((color, i) => ({ label: colorNames[i] ?? color, icon: swatch(color), onClick: () => s().editTrack(track.id, { color }) })) },
    { label: "Effects", icon: <SlidersHorizontal />, onClick: () => (s().selectTrack(track.id), s().set({ bottom: "effects" })) },
    { type: "separator" },
    { label: track.mute ? "Unmute" : "Mute", icon: <VolumeX />, onClick: () => s().lookTrack(track.id, { mute: !track.mute }) },
    { label: track.solo ? "Unsolo" : "Solo", icon: <Headphones />, onClick: () => s().lookTrack(track.id, { solo: !track.solo }) },
    { label: "Move Up", icon: <ArrowUp />, onClick: () => s().moveTrack(track.id, -1) },
    { label: "Move Down", icon: <ArrowDown />, onClick: () => s().moveTrack(track.id, 1) },
    ...folderItems(track.id, track.groupId),
    { type: "separator" },
    ...(track.type === "audio"
      ? [
          { label: "Import from Disk", icon: <FolderOpen />, onClick: () => pickAudio({ trackId: track.id }) },
          { label: "Split Into Stems", icon: <Layers />, disabled: splittable(track).length === 0, onClick: () => useSplitDialog.setState({ ids: splittable(track).map((r) => r.id) }) },
          { label: "Convert Voice", icon: <MicVocal />, disabled: remakeable(track).length === 0, onClick: () => openVoiceDialog(track) },
          { label: "Remove Reverb and Echo", icon: <Waves />, disabled: remakeable(track).length === 0, onClick: () => openReverbDialog(track) },
          { label: "Match Vocal Effects", icon: <AudioLines />, disabled: remakeable(track).length === 0 || !!useMatch.getState().running[track.id],onClick: () => openMatch(track.id) },
        ]
      : []),
    ...coverItems(track),
    { type: "submenu", label: "Export as", icon: <Download />, disabled: track.regions.length === 0 || !s().rights.export, items: exportFormats.map(({ value, label }) => ({ label, onClick: () => void exportTrack(track.id, value) })) },
    { label: "Duplicate", icon: <Copy />, onClick: () => s().duplicateTrack(track.id) },
    { label: "Delete", icon: <Trash2 />, danger: true, onClick: () => s().removeTrack(track.id) },
  ];
}

export function laneMenu(track: StudioTrack, beat: number): MenuItemSpec[] {
  const s = useStudio.getState;
  const at = snapBeat(beat);
  const own: MenuItemSpec =
    track.type === "audio"
      ? { label: "Import Audio Here", icon: <FolderOpen />, onClick: () => pickAudio({ trackId: track.id, beat: at }) }
      : { label: "New Region Here", icon: <Plus />, onClick: () => addRegionAt(track, beat) };
  return [
    { label: "Paste Here", icon: <ClipboardPaste />, disabled: s().clipboard.length === 0, onClick: () => s().pasteRegions(at) },
    own,
    { label: "Select All on Track", icon: <MousePointer2 />, disabled: track.regions.length === 0, onClick: () => s().set({ regionIds: track.regions.map((r) => r.id) }) },
    { type: "separator" },
    { type: "submenu", label: "Track", icon: <SlidersHorizontal />, items: trackMenu(track) },
  ];
}
