import { Diamond } from "lucide-react";
import type { StudioEffect, StudioTrack } from "@runo/shared";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { powerKey } from "../engine/automation";
import { hideLanes, switchHere, toggleKeyframe, toggleLane, useLaneShown } from "../keyframes";

const look = (used: boolean, shown: boolean) => cn("flex size-5 items-center justify-center rounded transition-colors hover:bg-background-glass-thick hover:text-foreground-primary", used ? "text-accent-brand" : "text-foreground-inactive", shown && "bg-accent-brand/20");

export function KeyframeButton({ track, lane, label, value, hit }: { track: StudioTrack; lane: string; label: string; value: number; hit: boolean }) {
  const used = !!track.automation[lane]?.length;
  const shown = useLaneShown(track.id, lane);
  const title = shown ? `Close the ${label} automation` : used ? `Show the ${label} automation` : `Automate ${label} from the playhead`;
  const more = used ? `Shift+click ${hit ? "removes the" : "adds a"} keyframe at the playhead` : "";
  return (
    <button type="button" aria-label={title} title={more ? `${title}. ${more}` : title} aria-pressed={shown} onClick={(e) => (e.shiftKey && used ? toggleKeyframe(track, lane, value) : toggleLane(track, lane, value, shown))} className={look(used, shown)}>
      <Diamond size={10} strokeWidth={2.5} fill={hit ? "currentColor" : "none"} />
    </button>
  );
}

export function PowerKeyframes({ track, effect, name, hit }: { track: StudioTrack; effect: StudioEffect; name: string; hit: boolean }) {
  const used = !!track.automation[powerKey(effect.id)]?.length;
  const shown = useLaneShown(track.id, powerKey(effect.id));
  return (
    <Menu
      align="start"
      trigger={
        <button type="button" aria-label={`Switch ${name} on or off at the playhead`} title="Switch on or off at the playhead" className={look(used, shown)}>
          <Diamond size={11} strokeWidth={2.5} fill={hit ? "currentColor" : "none"} />
        </button>
      }
      items={[
        { label: "Turn on from the playhead", onClick: () => switchHere(track, effect, 1) },
        { label: "Turn off from the playhead", onClick: () => switchHere(track, effect, 0) },
        ...(shown ? [{ label: "Close the automation", onClick: hideLanes }] : []),
        ...(hit ? [{ label: "Remove this switch", danger: true, onClick: () => switchHere(track, effect, null) }] : []),
      ]}
    />
  );
}
