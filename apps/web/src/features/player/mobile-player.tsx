import { useEffect, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ChevronDown, Info, ListMusic, MoreHorizontal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import type { Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useUi } from "@/app/ui-store";
import { usePatchSong, useSong } from "@/features/songs/use-songs";
import { useSongMenu } from "@/features/songs/song-menu";
import { usePlayer } from "./player-store";
import { ProgressBar } from "./progress-bar";
import { QueueList } from "./queue-panel";
import { Details } from "./details-panel";
import { streamText, useSongStream } from "./stream-store";

export function Sheet({ title, onClose, actions, children, className }: { title: ReactNode; onClose: () => void; actions?: ReactNode; children: ReactNode; className?: string }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className={cn("fixed inset-0 z-30 flex flex-col bg-background-primary pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] animate-sheet-up", className)}>
      <div className="flex h-14 shrink-0 items-center gap-2 px-2">
        <Button variant="tertiary" size="icon-sm" aria-label="Close" onClick={onClose}>
          <ChevronDown size={22} strokeWidth={1.75} />
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-center text-sm font-medium">{title}</h2>
        <div className="flex min-w-9 justify-end">{actions}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </div>
  );
}

function SongDotsMenu({ song }: { song: Song }) {
  const navigate = useNavigate();
  const close = useUi((s) => s.setMobileSheet);
  const { items, dialogs } = useSongMenu(song, () => {
    close(null);
    void navigate(`/song/${song.id}`);
  });
  return (
    <>
      <Menu
        items={items}
        trigger={
          <Button variant="tertiary" size="icon-sm" aria-label="More options">
            <MoreHorizontal size={20} strokeWidth={1.75} />
          </Button>
        }
      />
      {dialogs}
    </>
  );
}

function NowPlaying({ song }: { song: Song }) {
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const { toggle, next, prev, seek, toggleShuffle, cycleRepeat } = usePlayer.getState();
  const setSheet = useUi((s) => s.setMobileSheet);
  const patch = usePatchSong();
  const live = usePlayer((s) => s.stream);
  const songStream = useSongStream(song);
  const ready = song.status === "done";
  const playable = ready || !!songStream || !!live;
  const RepeatIcon = repeat === "one" ? Repeat1 : Repeat;

  return (
    <Sheet title="Now playing" onClose={() => setSheet(null)} actions={<SongDotsMenu key={song.id} song={song} />}>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-1 overflow-hidden">
        <div className="absolute inset-0 scale-150 bg-cover bg-center opacity-40 blur-3xl" style={{ backgroundImage: `url(${songArtUrl(song.artSeed)})` }} />
      </div>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-6 px-6 pb-6">
        <img src={songArtUrl(song.artSeed)} alt="" className="aspect-square w-full rounded-2xl object-cover shadow-2xl" />
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="truncate text-xl font-medium">{song.title}</p>
            <p className="line-clamp-2 text-sm text-foreground-tertiary">{song.caption || (ready ? formatDuration(song.duration) : songStream ? streamText(songStream, live?.waiting) : "Generating...")}</p>
          </div>
          <Button variant="tertiary" size="icon-sm" aria-label="Like" onClick={() => patch.mutate({ id: song.id, patch: { liked: !song.liked } })} className={cn(song.liked && "text-accent-brand")}>
            <ThumbsUp size={20} strokeWidth={1.75} fill={song.liked ? "currentColor" : "none"} />
          </Button>
          <Button variant="tertiary" size="icon-sm" aria-label="Dislike" onClick={() => patch.mutate({ id: song.id, patch: { disliked: !song.disliked } })} className={cn(song.disliked && "text-accent-brand")}>
            <ThumbsDown size={20} strokeWidth={1.75} fill={song.disliked ? "currentColor" : "none"} />
          </Button>
        </div>
        <ProgressBar position={position} duration={duration || song.duration || 0} onSeek={seek} disabled={!playable} live={live?.live} buffered={live?.buffered} />
        <div className="flex items-center justify-between">
          <Button variant="inherit" size="icon-sm" aria-label="Toggle shuffle" onClick={toggleShuffle} className={cn(shuffle ? "text-accent-brand" : "text-foreground-secondary")}>
            <Shuffle size={20} strokeWidth={1.75} />
          </Button>
          <Button variant="inherit" size="icon-sm" aria-label="Previous song" onClick={prev}>
            <SkipBack size={28} strokeWidth={0} fill="currentColor" />
          </Button>
          <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} disabled={!playable} className="flex size-16 items-center justify-center rounded-full bg-foreground-primary text-background-primary disabled:opacity-40">
            {playing ? <Pause size={28} strokeWidth={0} fill="currentColor" /> : <Play size={28} strokeWidth={0} fill="currentColor" className="ml-1" />}
          </button>
          <Button variant="inherit" size="icon-sm" aria-label="Next song" onClick={next}>
            <SkipForward size={28} strokeWidth={0} fill="currentColor" />
          </Button>
          <Button variant="inherit" size="icon-sm" aria-label="Toggle repeat" onClick={cycleRepeat} className={cn(repeat !== "off" ? "text-accent-brand" : "text-foreground-secondary")}>
            <RepeatIcon size={20} strokeWidth={1.75} />
          </Button>
        </div>
        <div className="flex items-center justify-center gap-3">
          <Button variant="secondary" size="md" onClick={() => setSheet("queue")}>
            <ListMusic size={16} strokeWidth={1.75} />
            Queue
          </Button>
          <Button variant="secondary" size="md" onClick={() => setSheet("details")}>
            <Info size={16} strokeWidth={1.75} />
            Details
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

function DetailsSheet({ song }: { song: Song }) {
  const setSheet = useUi((s) => s.setMobileSheet);
  const clear = useUi((s) => s.clearDetailsSong);
  const fresh = useSong(song.id);
  const close = () => {
    setSheet(null);
    clear();
  };
  return (
    <Sheet title={song.title} onClose={close}>
      <div className="mx-auto flex w-full max-w-md flex-col">
        <Details song={fresh.data?.song ?? song} />
      </div>
    </Sheet>
  );
}

function QueueSheet() {
  const setSheet = useUi((s) => s.setMobileSheet);
  const clear = usePlayer((s) => s.clear);
  const empty = usePlayer((s) => s.queue.length === 0);
  return (
    <Sheet
      title="Queue"
      onClose={() => setSheet(null)}
      actions={
        <Button variant="tertiary" size="icon-sm" aria-label="Clear queue" onClick={clear} disabled={empty}>
          <Trash2 size={18} strokeWidth={1.75} />
        </Button>
      }
    >
      <div className="px-2 pb-4">
        <QueueList />
      </div>
    </Sheet>
  );
}

export function MobileSheets() {
  const sheet = useUi((s) => s.mobileSheet);
  const selected = useUi((s) => s.detailsSong);
  const song = usePlayer((s) => s.queue[s.index] ?? null);
  if (sheet === "queue") return <QueueSheet />;
  if (sheet === "details" && (selected ?? song)) return <DetailsSheet song={(selected ?? song)!} />;
  if (sheet === "player" && song) return <NowPlaying song={song} />;
  return null;
}

export function MiniPlayer() {
  const song = usePlayer((s) => s.queue[s.index] ?? null);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const toggle = usePlayer((s) => s.toggle);
  const next = usePlayer((s) => s.next);
  const setSheet = useUi((s) => s.setMobileSheet);
  const live = usePlayer((s) => s.stream);
  const songStream = useSongStream(song);
  if (!song) return null;
  const ready = song.status === "done";
  const playable = ready || !!songStream || !!live;
  const total = live?.live ? live.buffered : duration || song.duration || 0;
  const fraction = total > 0 ? Math.min(1, position / total) : 0;
  return (
    <div className="relative mx-2 mb-1 shrink-0 overflow-hidden rounded-xl bg-background-tertiary shadow-lg">
      <div aria-hidden className="absolute inset-0 scale-125 bg-cover bg-center opacity-30 blur-2xl" style={{ backgroundImage: `url(${songArtUrl(song.artSeed)})` }} />
      <div className="relative flex h-14 items-center gap-3 pr-1 pl-2">
        <button type="button" onClick={() => setSheet("player")} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open now playing, ${song.title}`}>
          <img src={songArtUrl(song.artSeed)} alt="" className="size-10 shrink-0 rounded-md object-cover" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{song.title}</span>
            <span className="truncate text-xs text-foreground-tertiary">{ready ? formatDuration(song.duration) : songStream ? streamText(songStream, live?.waiting) : "Generating..."}</span>
          </span>
        </button>
        <Button variant="inherit" size="icon-sm" aria-label={playing ? "Pause" : "Play"} onClick={toggle} disabled={!playable}>
          {playing ? <Pause size={22} strokeWidth={0} fill="currentColor" /> : <Play size={22} strokeWidth={0} fill="currentColor" className="ml-0.5" />}
        </Button>
        <Button variant="inherit" size="icon-sm" aria-label="Next song" onClick={next}>
          <SkipForward size={20} strokeWidth={0} fill="currentColor" />
        </Button>
      </div>
      <div className="absolute inset-x-2 bottom-0 h-0.5 overflow-hidden rounded-full bg-white/15">
        <div className="h-full bg-foreground-primary" style={{ width: `${fraction * 100}%` }} />
      </div>
    </div>
  );
}
