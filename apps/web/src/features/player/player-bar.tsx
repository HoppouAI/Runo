import { Link, useNavigate } from "react-router";
import { Info, ListMusic, MoreHorizontal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, ThumbsDown, ThumbsUp, Volume1, Volume2, VolumeX } from "lucide-react";
import type { SongSummary as Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { usePatchSong } from "@/features/songs/use-songs";
import { useSongMenu } from "@/features/songs/song-menu";
import { useUi } from "@/app/ui-store";
import { usePlayer } from "./player-store";
import { ProgressBar } from "./progress-bar";
import { pendingText, useSongStream } from "./stream-store";
import { useIsNarrow } from "@/lib/use-mobile";
import { useSettings } from "@/features/setup/use-setup";
import { PlayerVisualizer } from "./player-visualizer";

const dotsButton = (disabled: boolean) => (
  <Button variant="inherit" size="icon-xs" aria-label="More options" disabled={disabled}>
    <MoreHorizontal size={16} strokeWidth={1.75} />
  </Button>
);

function PlayerBarMenu({ song }: { song: Song }) {
  const navigate = useNavigate();
  const { items, dialogs } = useSongMenu(song, () => void navigate(`/song/${song.id}`));
  return (
    <>
      <Menu side="top" items={items} trigger={dotsButton(false)} />
      {dialogs}
    </>
  );
}

export function PlayerBar() {
  const song = usePlayer((s) => s.queue[s.index] ?? null);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const live = usePlayer((s) => s.stream);
  const { toggle, next, prev, seek, setVolume, toggleMute, toggleShuffle, cycleRepeat } = usePlayer.getState();
  const patch = usePatchSong();
  const queueOpen = useUi((s) => s.queueOpen);
  const toggleQueue = useUi((s) => s.toggleQueue);
  const narrow = useIsNarrow();
  const detailsOpen = useUi((s) => (narrow ? s.detailsDrawer && s.detailsOpen : s.detailsOpen));
  const toggleDetails = useUi((s) => s.toggleDetails);
  const visualizer = !!useSettings().data?.playerVisualizer;

  const ready = !!song && song.status === "done";
  const songStream = useSongStream(song);
  const playable = ready || !!songStream || !!live;
  const subtitle = !song ? "" : ready ? formatDuration(song.duration) : pendingText(song, songStream, live?.waiting);
  const RepeatIcon = repeat === "one" ? Repeat1 : Repeat;
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <footer className="relative h-16 shrink-0 overflow-hidden bg-background-secondary text-sm font-medium after:pointer-events-none after:absolute after:inset-x-0 after:top-0 after:border-t after:border-border-primary">
      {song && (
        <div aria-hidden="true" className="absolute inset-0 overflow-clip">
          <div className="absolute inset-0 scale-125 bg-cover bg-center blur-2xl" style={{ backgroundImage: `url(${songArtUrl(song.artSeed)})` }} />
          <div className="absolute inset-0 bg-background-secondary/85" />
          {visualizer && <PlayerVisualizer seed={song.artSeed} />}
        </div>
      )}
      <div className="relative flex h-full items-center justify-between gap-2 px-6">
        <div className="mr-auto flex min-w-32 flex-1 shrink-0 items-center gap-2 self-stretch">
          {song ? (
            <>
              <Link to={`/song/${song.id}`} className="size-10 shrink-0 overflow-clip rounded-md">
                <img src={songArtUrl(song.artSeed)} alt="" className="size-full object-cover" />
              </Link>
              <div className="flex min-w-0 flex-col">
                <Link to={`/song/${song.id}`} className="truncate text-sm leading-5 font-medium hover:underline">
                  {song.title}
                </Link>
                <span className="truncate text-xs leading-4 font-medium text-foreground-tertiary">{subtitle}</span>
              </div>
            </>
          ) : (
            <span className="text-xs font-medium text-foreground-inactive">Nothing playing</span>
          )}
        </div>

        <div className="flex max-w-[min(50rem,100vw-32rem)] flex-1 basis-50 flex-col items-center justify-center gap-1">
          <div className="flex items-center gap-2">
            <Button variant="inherit" size="icon-xs" aria-label="Toggle shuffle" onClick={toggleShuffle} className={cn(shuffle ? "text-accent-brand" : "text-foreground-secondary")}>
              <Shuffle size={16} strokeWidth={1.75} />
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label="Previous song" onClick={prev} disabled={!song}>
              <SkipBack size={18} strokeWidth={0} fill="currentColor" />
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label={playing ? "Pause" : "Play"} onClick={toggle} disabled={!playable}>
              {playing ? <Pause size={20} strokeWidth={0} fill="currentColor" /> : <Play size={20} strokeWidth={0} fill="currentColor" className="ml-0.5" />}
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label="Next song" onClick={next} disabled={!song}>
              <SkipForward size={18} strokeWidth={0} fill="currentColor" />
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label="Toggle repeat" onClick={cycleRepeat} className={cn(repeat !== "off" ? "text-accent-brand" : "text-foreground-secondary")}>
              <RepeatIcon size={16} strokeWidth={1.75} />
            </Button>
          </div>
          <ProgressBar position={position} duration={duration || song?.duration || 0} onSeek={seek} disabled={!playable} live={live?.live} buffered={live?.buffered} className="w-full" />
        </div>

        <div className="ml-auto flex min-w-48 flex-1 shrink-0 items-center justify-end gap-2">
          <Button variant="inherit" size="icon-xs" aria-label="Queue" onClick={toggleQueue} className={cn(queueOpen && "text-accent-brand")}>
            <ListMusic size={16} strokeWidth={1.75} />
          </Button>
          <div className="flex items-center gap-1">
            <Button variant="inherit" size="icon-xs" aria-label="Like" disabled={!song} onClick={() => song && patch.mutate({ id: song.id, patch: { liked: !song.liked } })} className={cn(song?.liked && "text-accent-brand")}>
              <ThumbsUp size={16} strokeWidth={1.75} fill={song?.liked ? "currentColor" : "none"} />
            </Button>
            <Button variant="inherit" size="icon-xs" aria-label="Dislike" disabled={!song} onClick={() => song && patch.mutate({ id: song.id, patch: { disliked: !song.disliked } })} className={cn(song?.disliked && "text-accent-brand")}>
              <ThumbsDown size={16} strokeWidth={1.75} fill={song?.disliked ? "currentColor" : "none"} />
            </Button>
          </div>
          {song ? <PlayerBarMenu key={song.id} song={song} /> : dotsButton(true)}
          <div className="group/vol flex items-center gap-1">
            <Button variant="inherit" size="icon-xs" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
              <VolumeIcon size={16} strokeWidth={1.75} />
            </Button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="h-1 w-0 cursor-pointer appearance-none rounded-full bg-background-glass-dense opacity-0 transition-[width,opacity] duration-200 accent-foreground-primary group-hover/vol:w-24 group-hover/vol:opacity-100 focus-visible:w-24 focus-visible:opacity-100"
            />
          </div>
          <Button variant="inherit" size="icon-xs" aria-label="Toggle song details panel" aria-pressed={detailsOpen} onClick={toggleDetails} disabled={!song} className={cn("h-7 w-7", !detailsOpen && "text-foreground-secondary")}>
            <Info size={20} strokeWidth={1.75} />
          </Button>
        </div>
      </div>
    </footer>
  );
}
