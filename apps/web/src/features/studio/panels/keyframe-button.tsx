import { Diamond } from "lucide-react";
import type { StudioTrack } from "@runo/shared";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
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

export function SwitchKeyframes({ track, lane, label, on, off, hit }: { track: StudioTrack; lane: string; label: string; on: string; off: string; hit: boolean }) {
  const used = !!track.automation[lane]?.length;
  const shown = useLaneShown(track.id, lane);
  return (
    <Menu
      align="start"
      trigger={
        <button type="button" aria-label={label} title={label} className={look(used, shown)}>
          <Diamond size={11} strokeWidth={2.5} fill={hit ? "currentColor" : "none"} />
        </button>
      }
      items={[
        { label: `${on} from the playhead`, onClick: () => switchHere(track, lane, 1) },
        { label: `${off} from the playhead`, onClick: () => switchHere(track, lane, 0) },
        ...(shown ? [{ label: "Close the automation", onClick: hideLanes }] : []),
        ...(hit ? [{ label: "Remove this switch", danger: true, onClick: () => switchHere(track, lane, null) }] : []),
      ]}
    />
  );
}
