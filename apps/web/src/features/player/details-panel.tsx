import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ChevronDown, Copy, Download, Music2, Pause, Play, ThumbsDown, ThumbsUp, X } from "lucide-react";
import type { Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { SlidePanel } from "@/components/ui/slide-panel";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, formatRelative, songArtUrl } from "@/lib/format";
import { useUi } from "@/app/ui-store";
import { usePatchSong, useSong } from "@/features/songs/use-songs";
import { usePlayer } from "./player-store";
import { useIsNarrow } from "@/lib/use-mobile";
import { KnobRows, SourceCard, songKnobs } from "./details-extras";
import { StemsCard } from "@/features/stems/stems-list";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { SyncedLyrics } from "@/features/song/synced-lyrics";
import { SongScoreCard } from "@/features/score/song-score";

const tierLabel: Record<string, string> = { fast: "Fast", quality: "Quality", "xl-fast": "XL Fast", "xl-blend": "XL Blend", "xl-quality": "XL Quality", studio: "Studio", "xl-studio": "XL Studio", "turbo-studio": "Turbo Studio", yue2: "YuE2" };

function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`));
  };
  return (
    <button type="button" onClick={copy} title={`Copy ${label.toLowerCase()}`} aria-label={`Copy ${label.toLowerCase()}`} className={cn("flex size-5 shrink-0 items-center justify-center p-0.5 text-foreground-tertiary transition-colors hover:text-foreground-primary", className)}>
      <Copy size={16} strokeWidth={1.75} />
    </button>
  );
}

function StatPill({ icon, value, label, active, onClick, filled }: { icon: typeof Play; value: string; label: string; active?: boolean; onClick?: () => void; filled?: boolean }) {
  const Icon = icon;
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={active} disabled={!onClick} className={cn("flex h-7 items-center justify-center gap-1 rounded-full px-3 text-sm font-medium transition-colors", filled ? "bg-background-tertiary hover:bg-dumbo-200" : "bg-background-fog-thin hover:bg-background-fog-thick", active && "text-accent-brand")}>
      <Icon size={16} strokeWidth={1.75} fill={active ? "currentColor" : "none"} />
      <span className="px-0.5">{value}</span>
    </button>
  );
}

export function Details({ song }: { song: Song }) {
  const navigate = useNavigate();
  const patch = usePatchSong();
  const [stylesOpen, setStylesOpen] = useState(false);
  const ready = song.status === "done";
  const lyrics = song.instrumental ? "[Instrumental]" : song.lyrics;
  const longStyles = song.caption.length > 90;
  const knobs = songKnobs(song);
  const expandable = longStyles || knobs.length > 0;
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const onPlay = () => {
    const player = usePlayer.getState();
    if (current) player.toggle();
    else player.play(song);
  };

  const remix = () => {
    guardedAttach(song, "cover");
    void navigate("/create");
  };

  return (
    <div className="relative z-1 flex flex-1 flex-col items-stretch gap-4 p-4">
      <div className="mx-auto size-31.5 overflow-hidden rounded-2xl">
        <img src={songArtUrl(song.artSeed)} alt="" className="size-full object-cover" />
      </div>
      <div className="grid grid-cols-[60px_60px_60px_28px] gap-1">
        <StatPill icon={current && playing ? Pause : Play} value={String(song.playCount)} label={current && playing ? "Pause" : "Play"} onClick={ready ? onPlay : undefined} />
        <StatPill icon={ThumbsUp} value={song.liked ? "1" : "0"} label="Like" active={song.liked} onClick={() => patch.mutate({ id: song.id, patch: { liked: !song.liked } })} />
        <StatPill icon={ThumbsDown} value={song.disliked ? "1" : "0"} label="Dislike" active={song.disliked} filled onClick={() => patch.mutate({ id: song.id, patch: { disliked: !song.disliked } })} />
        <a href={`/media/songs/${song.id}.mp3?download`} download aria-label="Download" className={cn("flex size-7 items-center justify-center rounded-full bg-background-tertiary hover:bg-dumbo-200", !ready && "pointer-events-none opacity-40")}>
          <Download size={16} strokeWidth={1.75} />
        </a>
      </div>
      <h3 className="text-lg leading-normal font-normal break-words">
        <Link to={`/song/${song.id}`} className="hover:underline">
          {song.title}
        </Link>
      </h3>
      <p className="-mt-4 text-sm text-foreground-secondary">
        {formatDuration(song.duration)}
        {song.modelTier ? `, ${tierLabel[song.modelTier] ?? song.modelTier}` : ""}
      </p>
      <Button variant="standard" shape="rounded" onClick={remix} disabled={!ready || !song.hasLatent} className="h-12.5 w-full rounded-2xl px-2 py-3.25 text-xs">
        <Music2 size={16} strokeWidth={1.75} />
        Remix/Edit
      </Button>
      <div className="rounded-2xl bg-background-fog-thin p-4">
        <div className="mb-1 text-xs leading-4 text-foreground-tertiary">Styles</div>
        <div className="flex items-start gap-2">
          <p className={cn("min-w-0 flex-1 text-xs leading-[1.3] break-words text-foreground-tertiary", !stylesOpen && "line-clamp-2")}>{song.caption || "No style yet"}</p>
          <CopyButton text={song.caption} label="Styles" />
        </div>
        {stylesOpen && <KnobRows knobs={knobs} />}
        {expandable && (
          <button type="button" onClick={() => setStylesOpen((v) => !v)} className="mt-3 -mb-2 flex w-full items-center justify-center gap-1 border-t border-border-primary py-2 text-xs font-medium transition-colors hover:rounded-lg hover:border-transparent hover:bg-background-glass-thick">
            {stylesOpen ? "Show Less" : "Show More"}
            <ChevronDown size={14} strokeWidth={2} className={cn("transition-transform", stylesOpen && "rotate-180")} />
          </button>
        )}
      </div>
      <SourceCard song={song} />
      <StemsCard song={song} />
      <SongScoreCard song={song} />
      <div className="relative">
        <SyncedLyrics song={song} className="pr-6 text-sm leading-normal wrap-anywhere" />
        {lyrics && <CopyButton text={lyrics} label="Lyrics" className="absolute top-0 right-0" />}
      </div>
      <div className="text-center text-xs text-foreground-tertiary">{formatRelative(song.createdAt)}</div>
    </div>
  );
}

const minDetailsWidth = 260;
const maxDetailsWidth = 560;

function ResizeHandle({ width, onWidthChange }: { width: number; onWidthChange: (width: number) => void }) {
  const startRef = useRef<{ x: number; w: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    startRef.current = { x: e.clientX, w: width };
    setDragging(true);
  };

  const onMove = useCallback(
    (e: globalThis.PointerEvent) => {
      const start = startRef.current;
      if (!start) return;
      onWidthChange(Math.round(Math.min(maxDetailsWidth, Math.max(minDetailsWidth, start.w + (start.x - e.clientX)))));
    },
    [onWidthChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const up = () => {
      startRef.current = null;
      setDragging(false);
    };
    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, onMove]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize song details"
      aria-valuenow={width}
      aria-valuemin={minDetailsWidth}
      aria-valuemax={maxDetailsWidth}
      onPointerDown={onDown}
      onDoubleClick={() => onWidthChange(300)}
      className="group/handle absolute inset-y-4 left-0 z-20 w-3 cursor-ew-resize"
    >
      <div className={cn("absolute inset-y-0 left-0 w-px rounded-full transition-colors group-hover/handle:bg-border-primary", dragging && "bg-accent-brand/60")} />
    </div>
  );
}

export function DetailsPanel() {
  const narrow = useIsNarrow();
  const open = useUi((s) => (narrow ? s.detailsDrawer && s.detailsOpen : s.detailsOpen));
  const queueOpen = useUi((s) => s.queueOpen);
  const setOpen = useUi((s) => s.setDetailsOpen);
  const width = useUi((s) => s.detailsWidth);
  const setWidth = useUi((s) => s.setDetailsWidth);
  const selected = useUi((s) => s.detailsSong);
  const clearSelected = useUi((s) => s.clearDetailsSong);
  const playing = usePlayer((s) => s.queue[s.index] ?? null);
  const fresh = useSong(selected?.id ?? null);
  const lastPlayingId = useRef(playing?.id ?? null);
  useEffect(() => {
    if (playing?.id === lastPlayingId.current) return;
    lastPlayingId.current = playing?.id ?? null;
    clearSelected();
  }, [playing?.id, clearSelected]);
  const song = selected ? (fresh.data?.song ?? selected) : playing;
  useEffect(() => {
    if (!narrow || !open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[role="dialog"],[role="menu"]') && setOpen(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [narrow, open, setOpen]);
  const lastSong = useRef(song);
  if (song) lastSong.current = song;
  const shown = lastSong.current;
  if (!shown) return null;
  return (
    <SlidePanel open={open && !queueOpen && !!song} width={narrow ? Math.min(width, 360) : width} overlay={narrow} className={cn(narrow && "inset-y-0 right-0")}>
      <aside className={cn("relative isolate h-full w-full overflow-hidden bg-background-primary", narrow && "shadow-[-8px_0_32px_rgba(0,0,0,0.45)]")}>
        <ResizeHandle width={width} onWidthChange={setWidth} />
        <div className="absolute inset-y-0 left-0 w-full overflow-y-scroll py-4 pr-4 scrollbar-hide">
          <div className="relative min-h-full">
            <Button variant="secondary" size="icon-sm" aria-label="Close song details" onClick={() => setOpen(false)} className="absolute top-3 right-3 z-10">
              <X size={20} strokeWidth={1.75} />
            </Button>
            <div className="relative flex min-h-full flex-col rounded-2xl border border-border-primary bg-background-primary shadow-[0_0_20px_10px_rgba(0,0,0,0.16)]">
              <Details song={shown} />
            </div>
          </div>
        </div>
      </aside>
    </SlidePanel>
  );
}
