import { ListMusic, Pause, Play, Trash2, X } from "lucide-react";
import type { SongSummary as Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { SlidePanel } from "@/components/ui/slide-panel";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useUi } from "@/app/ui-store";
import { usePlayer } from "./player-store";
import { useIsNarrow } from "@/lib/use-mobile";

function QueueRow({ song, index, active }: { song: Song; index: number; active: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const playQueue = usePlayer((s) => s.playQueue);
  const toggle = usePlayer((s) => s.toggle);
  const queue = usePlayer((s) => s.queue);
  const removeFromQueue = usePlayer((s) => s.removeFromQueue);
  const jump = () => (active ? toggle() : playQueue(queue, index));
  return (
    <div className={cn("group flex h-14 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-background-fog-thin", active && "bg-background-fog-thin")}>
      <button type="button" onClick={jump} aria-label={active && playing ? `Pause ${song.title}` : `Play ${song.title}`} className="relative size-10 shrink-0 overflow-hidden rounded-md">
        <img src={songArtUrl(song.artSeed)} alt="" className="size-full object-cover" />
        <span className={cn("absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity", active && playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
          {active && playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
        </span>
      </button>
      <button type="button" onClick={jump} className="flex min-w-0 flex-1 flex-col items-start text-left">
        <span className={cn("w-full truncate text-sm font-medium", active && "text-accent-brand")}>{song.title}</span>
        <span className="text-xs text-foreground-tertiary">{formatDuration(song.duration)}</span>
      </button>
      <Button variant="tertiary" size="icon-xs" aria-label="Remove from queue" onClick={() => removeFromQueue(index)} className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100">
        <X size={14} strokeWidth={2} />
      </Button>
    </div>
  );
}

export function QueueList() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const current = queue[index];
  const upNext = queue.slice(index + 1);
  const earlier = queue.slice(0, Math.max(0, index));
  if (queue.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <ListMusic size={28} strokeWidth={1.25} className="text-foreground-tertiary" />
        <p className="font-display font-bold text-xl">Queue is empty</p>
        <p className="text-sm text-foreground-tertiary">Play a song or pick Add to queue from a song menu.</p>
      </div>
    );
  }
  return (
    <>
      {current && (
        <>
          <p className="px-2 pt-1 pb-2 text-xs font-medium tracking-wide text-foreground-tertiary uppercase">Now playing</p>
          <QueueRow song={current} index={index} active />
        </>
      )}
      {upNext.length > 0 && (
        <>
          <p className="px-2 pt-4 pb-2 text-xs font-medium tracking-wide text-foreground-tertiary uppercase">Next up</p>
          {upNext.map((song, i) => (
            <QueueRow key={song.id} song={song} index={index + 1 + i} active={false} />
          ))}
        </>
      )}
      {earlier.length > 0 && (
        <>
          <p className="px-2 pt-4 pb-2 text-xs font-medium tracking-wide text-foreground-tertiary uppercase">Played</p>
          {earlier.map((song, i) => (
            <QueueRow key={song.id} song={song} index={i} active={false} />
          ))}
        </>
      )}
    </>
  );
}

export function QueuePanel() {
  const open = useUi((s) => s.queueOpen);
  const setOpen = useUi((s) => s.setQueueOpen);
  const queue = usePlayer((s) => s.queue);
  const clear = usePlayer((s) => s.clear);
  const narrow = useIsNarrow();
  return (
    <SlidePanel open={open} width={360} overlay={narrow} className={cn(narrow && "inset-y-2 right-2 max-w-[calc(100%-1rem)]")}>
      <aside className={cn("flex h-full w-full flex-col overflow-hidden rounded-xl bg-background-secondary", narrow && "shadow-[-8px_0_32px_rgba(0,0,0,0.45)]")}>
        <div className="flex h-17 shrink-0 items-center justify-between px-4">
          <h2 className="text-base font-medium">Queue</h2>
          <div className="flex items-center gap-1">
            <Button variant="tertiary" size="icon-sm" aria-label="Clear queue" onClick={clear} disabled={queue.length === 0}>
              <Trash2 size={16} strokeWidth={1.75} />
            </Button>
            <Button variant="tertiary" size="icon-sm" aria-label="Close queue" onClick={() => setOpen(false)}>
              <X size={16} strokeWidth={1.75} />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          <QueueList />
        </div>
      </aside>
    </SlidePanel>
  );
}
