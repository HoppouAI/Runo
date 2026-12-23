import { ClipboardPaste, Copy, FileMusic, Merge, RotateCcw, Scissors, SquareSplitHorizontal, Trash2, VolumeX } from "lucide-react";
import type { StudioRegion, StudioTrack } from "@runo/shared";
import type { MenuItemSpec } from "@/components/ui/menu";
import { secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { copySung, joinNotes, pasteSung, removeSung, splitNote, sungNotes, sungTime } from "../sung-edits";
import { makeMidi } from "../sung-midi";
import { resetNotes } from "../sung-time";

export function sungMenu(track: StudioTrack, region: StudioRegion, at: { id: string; beat: number }): MenuItemSpec[] {
  const { noteIds, sungClip, doc } = useStudio.getState();
  const picked = (sungNotes(region) ?? []).filter((n) => noteIds.includes(n.id));
  const none = picked.length === 0;
  const copies = picked.some((n) => n.lane);
  return [
    { label: "Cut", icon: <Scissors />, disabled: none, onClick: () => void copySung(region, true) },
    { label: "Copy", icon: <Copy />, disabled: none, onClick: () => void copySung(region, false) },
    { label: "Paste Here", icon: <ClipboardPaste />, disabled: !sungClip, onClick: () => void pasteSung(region, track.id, region.start + at.beat) },
    { type: "separator" },
    { label: "Split Here", icon: <SquareSplitHorizontal />, disabled: !at.id, onClick: () => splitNote(region, at.id, sungTime(region, secondsPerBeat(doc.bpm)).secondsOf(at.beat)) },
    { label: "Join", icon: <Merge />, disabled: picked.length < 2, onClick: () => joinNotes(region, noteIds) },
    { label: "Turn Into MIDI Notes", icon: <FileMusic />, onClick: () => void makeMidi(region.id, noteIds) },
    { label: "Reset", icon: <RotateCcw />, disabled: none || !region.sung, onClick: () => resetNotes(region, noteIds) },
    { label: copies ? "Delete" : !none && picked.every((n) => n.muted) ? "Unsilence" : "Silence", icon: copies ? <Trash2 /> : <VolumeX />, danger: copies, disabled: none, onClick: () => removeSung(region, noteIds) },
  ];
}
