import type { RefObject } from "react";
import { Popover } from "@base-ui/react/popover";
import { create } from "zustand";
import type { StudioTrack } from "@runo/shared";
import { arrowClass, Nub } from "@/components/ui/menu";
import { ColorPicker } from "../color-picker";
import { useStudio } from "../studio-store";

export const useTrackColor = create<{ id: string }>(() => ({ id: "" }));

export function TrackColor({ track, anchor }: { track: StudioTrack; anchor: RefObject<Element | null> }) {
  return (
    <Popover.Root open onOpenChange={(on) => !on && useTrackColor.setState({ id: "" })}>
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" alignOffset={-12} sideOffset={10} collisionPadding={8} className="z-50">
          <Popover.Popup aria-label={`Color of ${track.name}`} className="popup p-3.5 text-foreground-primary">
            <Popover.Arrow className={arrowClass}>
              <Nub />
            </Popover.Arrow>
            <ColorPicker value={track.color} onChange={(color, dragging) => useStudio.getState().editTrack(track.id, { color }, dragging ? "color" : undefined)} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
