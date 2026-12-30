import { Headphones } from "lucide-react";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { player } from "../engine/player";
import { useStudio } from "../studio-store";
import { useSyncPlayback } from "./sync";
import { useHere, useSharing, useSync } from "./use-people";

export function SyncButton() {
  const id = useStudio((s) => s.projectId);
  const shared = (useSharing(id).data?.members.length ?? 0) > 0;
  return shared ? <Toggle id={id} /> : null;
}

function Toggle({ id }: { id: string }) {
  const on = useSync((s) => s.on);
  const others = useHere((s) => s.here).filter((h) => h.sync);
  useSyncPlayback(id);
  const names = [...new Set(others.map((h) => h.name))].join(", ");
  const count = others.length + (on ? 1 : 0);
  const title = on ? (names ? `Playing in sync with ${names}` : "Sync is on. Waiting for someone else to turn theirs on") : names ? `${names} turned on Sync. Turn yours on to hear and see the same thing` : "Share playback, mute, solo, the loop and minimizing with everyone else who turns this on";
  const toggle = () => {
    useSync.setState({ on: !on });
    if (on) return;
    void player.prepare().catch(say);
    if (!names) toast.info("Sync is on. Playback, mute, solo and the loop are shared with everyone else who turns theirs on");
  };
  return (
    <button
      type="button"
      aria-label="Sync playback"
      aria-pressed={on}
      title={title}
      onClick={toggle}
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-foreground-secondary transition-colors outline-none hover:bg-background-glass-thick hover:text-foreground-primary focus-visible:ring-2 focus-visible:ring-border-focus/60",
        on && "bg-accent-brand/20 text-accent-brand hover:bg-accent-brand/30 hover:text-accent-brand",
      )}
    >
      <Headphones size={16} />
      Sync
      {count > 0 && <span className="font-mono tabular-nums">{count}</span>}
    </button>
  );
}
