import { Activity, Magnet, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { IconButton } from "./controls";
import { MidiMenu } from "./midi-menu";
import { clamp } from "./model";
import { SyncButton } from "./people/sync-button";
import { useStudio } from "./studio-store";
import { BeatsPicker, Clock, KeyPicker, MasteringButton, MetronomeButton, MetronomeMenu, PlayButtons, TempoBox } from "./transport";

export function MobileSettings() {
  const { snap, automation, pxPerBeat, set } = useStudio();
  const zoom = (by: number) => set({ pxPerBeat: clamp(pxPerBeat * by, 1.5, 400) });
  return (
    <div className="flex h-11 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border-primary bg-background-secondary px-2 [scrollbar-width:none]">
      <SyncButton />
      <TempoBox />
      <BeatsPicker />
      <KeyPicker />
      <MidiMenu />
      <MetronomeButton />
      <MetronomeMenu />
      <IconButton label="Snap to grid" active={snap} onClick={() => set({ snap: !snap })}>
        <Magnet size={16} />
      </IconButton>
      <IconButton label="Automation" active={automation} onClick={() => set({ automation: !automation })}>
        <Activity size={16} />
      </IconButton>
      <IconButton label="Zoom out" onClick={() => zoom(1 / 1.4)}>
        <ZoomOut size={16} />
      </IconButton>
      <IconButton label="Zoom in" onClick={() => zoom(1.4)}>
        <ZoomIn size={16} />
      </IconButton>
      <MasteringButton />
    </div>
  );
}

export function MobileTransport() {
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const { undo, redo } = useStudio.getState();
  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-1 border-t border-border-primary bg-background-secondary px-2">
      <div className="flex">
        <IconButton label="Undo" disabled={!canUndo} onClick={undo}>
          <Undo2 size={18} />
        </IconButton>
        <IconButton label="Redo" disabled={!canRedo} onClick={redo}>
          <Redo2 size={18} />
        </IconButton>
      </div>
      <div className="flex items-center gap-1.5">
        <PlayButtons />
      </div>
      <Clock />
    </div>
  );
}
