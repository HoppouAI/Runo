import { Diamond } from "lucide-react";
import type { StudioEffect, StudioTrack } from "@runo/shared";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { powerKey } from "../engine/automation";
import { switchHere, toggleKeyframe } from "../keyframes";

const look = (used: boolean) => cn("flex size-5 items-center justify-center rounded transition-colors hover:bg-background-glass-thick hover:text-foreground-primary", used ? "text-accent-brand" : "text-foreground-inactive");

export function KeyframeButton({ track, lane, label, value, hit }: { track: StudioTrack; lane: string; label: string; value: number; hit: boolean }) {
  const used = !!track.automation[lane]?.length;
  const title = hit ? `Remove the ${label} keyframe at the playhead` : `Add a ${label} keyframe at the playhead`;
  return (
    <button type="button" aria-label={title} title={title} aria-pressed={hit} onClick={() => toggleKeyframe(track, lane, value)} className={look(used)}>
      <Diamond size={10} strokeWidth={2.5} fill={hit ? "currentColor" : "none"} />
    </button>
  );
}

export function PowerKeyframes({ track, effect, name, hit }: { track: StudioTrack; effect: StudioEffect; name: string; hit: boolean }) {
  const used = !!track.automation[powerKey(effect.id)]?.length;
  return (
    <Menu
      align="start"
      trigger={
        <button type="button" aria-label={`Switch ${name} on or off at the playhead`} title="Switch on or off at the playhead" className={look(used)}>
          <Diamond size={11} strokeWidth={2.5} fill={hit ? "currentColor" : "none"} />
        </button>
      }
      items={[
        { label: "Turn on from the playhead", onClick: () => switchHere(track, effect, 1) },
        { label: "Turn off from the playhead", onClick: () => switchHere(track, effect, 0) },
        ...(hit ? [{ label: "Remove this switch", danger: true, onClick: () => switchHere(track, effect, null) }] : []),
      ]}
    />
  );
}
