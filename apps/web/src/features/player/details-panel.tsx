import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router";
import { navigate } from "@/lib/navigate";
import { ChevronDown, Copy, Download, Music2, Pause, Play, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { flashAttribution, latentReady, type Song, type SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { SlidePanel } from "@/components/ui/slide-panel";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, formatRelative, songArtUrl } from "@/lib/format";
import { useUi } from "@/app/ui-store";
import { loadSong, useFullSong, usePatchSong, useSong } from "@/features/songs/use-songs";
import { usePlayer } from "./player-store";
import { useIsNarrow } from "@/lib/use-mobile";
import { KnobRows, SourceCard, songKnobs } from "./details-extras";
import { StemsCard } from "@/features/stems/stems-list";
import { useSees } from "@/features/auth/use-parts";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { SyncedLyrics } from "@/features/song/synced-lyrics";
import { SongScoreCard } from "@/features/score/song-score";

const tierLabel: Record<string, string> = { fast: "Fast", quality: "Quality", "xl-fast": "XL Fast", "hoppouai-fast": "HoppouAI Fast V1", hoppouai: "HoppouAI V1", "hoppouai-v2": "HoppouAI V2", "xl-blend": "XL Blend", "xl-quality": "XL Quality", studio: "Studio", "xl-studio": "XL Studio", "turbo-studio": "Turbo Studio", yue2: "YuE2", flash: "ACE Music Flash" };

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

const action = "flex h-10 items-center justify-center rounded-xl transition-colors disabled:pointer-events-none disabled:opacity-40";

function ActionButton({ icon: Icon, label, active, onClick, disabled }: { icon: typeof Play; label: string; active?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={active} className={cn(action, active ? "bg-accent-brand/15 text-accent-brand" : "bg-background-fog-thin text-foreground-secondary hover:bg-background-fog-thick hover:text-foreground-primary")}>
      <Icon size={18} strokeWidth={1.75} fill={active ? "currentColor" : "none"} />
    </button>
  );
}

export function Details({ song }: { song: SongSummary | Song }) {
  const patch = usePatchSong();
  const sees = useSees();
  const full = useFullSong(song);
  const [stylesOpen, setStylesOpen] = useState(false);
  const ready = song.status === "done";
  const lyrics = full ? (full.instrumental ? "[Instrumental]" : full.lyrics) : "";
  const longStyles = song.caption.length > 90;
  const knobs = full ? songKnobs(full) : [];
  const expandable = longStyles || knobs.length > 0;
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const onPlay = () => {
    const player = usePlayer.getState();
    if (current) player.toggle();
    else player.play(song);
  };

  const remix = () => {
    void loadSong(song).then(
      (loaded) => {
        guardedAttach(loaded, "cover");
        void navigate("/create");
      },
      (err: Error) => toast.error(err.message),
    );
  };

  return (
    <div className="relative z-1 flex flex-1 flex-col items-stretch gap-4 p-4">
      <div className="relative mx-auto mt-2 aspect-square w-full max-w-44">
        <img src={songArtUrl(song.artSeed)} alt="" aria-hidden className="absolute inset-0 -z-1 size-full scale-110 rounded-3xl object-cover opacity-50 blur-2xl" />
        <img src={songArtUrl(song.artSeed)} alt="" className="size-full rounded-2xl object-cover shadow-[0_12px_32px_rgba(0,0,0,0.45)] ring-1 ring-border-primary" />
      </div>
      <div className="flex flex-col gap-1 text-center">
        <h3 className="font-display text-xl leading-tight font-bold break-words">
          <Link to={`/song/${song.id}`} className="hover:underline">
            {song.title}
          </Link>
        </h3>
        <p className="text-xs text-foreground-tertiary">
          {[formatDuration(song.duration), song.modelTier ? (tierLabel[song.modelTier] ?? song.modelTier) : "", `${song.playCount} ${song.playCount === 1 ? "play" : "plays"}`].filter(Boolean).join(", ")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-4 gap-2">
          <button type="button" onClick={onPlay} disabled={!ready} aria-label={current && playing ? "Pause" : "Play"} title={current && playing ? "Pause" : "Play"} className={cn(action, "bg-foreground-primary text-background-primary hover:bg-ink-800")}>
            {current && playing ? <Pause size={18} strokeWidth={2} fill="currentColor" /> : <Play size={18} strokeWidth={2} fill="currentColor" className="translate-x-px" />}
          </button>
          <ActionButton icon={ThumbsUp} label={song.liked ? "Remove like" : "Like"} active={song.liked} onClick={() => patch.mutate({ id: song.id, patch: { liked: !song.liked } })} />
          <ActionButton icon={ThumbsDown} label={song.disliked ? "Remove dislike" : "Dislike"} active={song.disliked} onClick={() => patch.mutate({ id: song.id, patch: { disliked: !song.disliked } })} />
          <a href={`/media/songs/${song.id}.mp3?download`} download aria-label="Download" title="Download" className={cn(action, "bg-background-fog-thin text-foreground-secondary hover:bg-background-fog-thick hover:text-foreground-primary", !ready && "pointer-events-none opacity-40")}>
            <Download size={18} strokeWidth={1.75} />
          </a>
        </div>
        {sees("create") && (
          <Button variant="standard" shape="rounded" onClick={remix} disabled={!ready || !latentReady(song)} className="h-10 w-full gap-2 rounded-xl text-sm">
            <Music2 size={16} strokeWidth={1.75} />
            Remix/Edit
          </Button>
        )}
      </div>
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
      {full && <SourceCard song={full} />}
      <StemsCard song={song} />
      {full && <SongScoreCard song={full} />}
      {full && (
        <div className="relative">
          <SyncedLyrics song={full} className="pr-6 text-sm leading-normal wrap-anywhere" />
          {lyrics && <CopyButton text={lyrics} label="Lyrics" className="absolute top-0 right-0" />}
        </div>
      )}
      {song.modelTier === "flash" && (
        <div className="text-center text-xs text-foreground-tertiary">
          Made with{" "}
          <a href={flashAttribution.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground-secondary">
            {flashAttribution.label}
          </a>{" "}
          v1 Flash
        </div>
      )}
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
