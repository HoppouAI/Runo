import { memo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Link } from "react-router";
import { navigate } from "@/lib/navigate";
import { latentReady, songLabel, type Song, type SongSummary } from "@runo/shared";
import { Download, MoreHorizontal, Pause, Pencil, Play, ThumbsDown, ThumbsUp, Wand2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ContextMenu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { ShinyText } from "@/components/ui/shiny-text";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useUi } from "@/app/ui-store";
import { usePlayer } from "@/features/player/player-store";
import { useSongStream } from "@/features/player/stream-store";
import { VoiceChip } from "@/features/voices/voice-chip";
import { loadSong, useCancelSong, usePatchSong } from "./use-songs";
import { SongMenu } from "./song-menu";
import { useSelection } from "./selection-store";
import { useSees } from "@/features/auth/use-parts";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { useJobEta } from "@/features/engine/progress-store";
import { ProgressRing, statusLine } from "./song-progress";
import { isMobile } from "@/lib/use-mobile";

type Props = { song: SongSummary; queue: SongSummary[] | (() => SongSummary[]) };

const statusLabel: Record<Song["status"], string> = {
  queued: "Waiting in line",
  planning: "Writing the song",
  generating: "Making the sound",
  finishing: "Finishing up",
  done: "",
  failed: "Failed",
  cancelled: "Cancelled",
};

const uploadStatusLabel: Record<Song["status"], string> = {
  queued: "Waiting to import",
  planning: "Converting the audio",
  generating: "Encoding for the engine",
  finishing: "Listening for style and lyrics",
  done: "",
  failed: "Import failed",
  cancelled: "Cancelled",
};

export const kindLabel: Partial<Record<Song["kind"], string>> = {
  cover: "Cover",
  remaster: "Remaster",
  extend: "Extend",
  replace: "Edit",
  edit: "Edit",
  stem: "Stem",
  layer: "Layer",
  upload: "Upload",
  sample: "Sample",
  voice: "Voice",
};

export const tierLabel: Record<string, string> = { fast: "fast", quality: "hq", "xl-fast": "xl", "hoppouai-fast": "hoppouai fast", hoppouai: "hoppouai", "hoppouai-v2": "hoppouai v2", "xl-blend": "xl blend", "xl-quality": "xl hq", studio: "studio", "xl-studio": "xl studio", "turbo-studio": "turbo studio", yue2: "yue2" };

export const SongRow = memo(function SongRow({ song, queue: queueProp }: Props) {
  const queue = () => (typeof queueProp === "function" ? queueProp() : queueProp);
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const isPlaying = usePlayer((s) => s.playing && s.queue[s.index]?.id === song.id);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const selected = useSelection((s) => s.ids.includes(song.id));
  const anySelected = useSelection((s) => s.ids.length > 0);
  const toggleSelected = useSelection((s) => s.toggle);
  const rangeTo = useSelection((s) => s.rangeTo);
  const showDetails = useUi((s) => s.showDetails);
  const inDetails = useUi((s) => s.detailsOpen && !s.queueOpen && (s.detailsSong ? s.detailsSong.id === song.id : current));
  const patch = usePatchSong();
  const cancel = useCancelSong();
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState<"ready" | "open" | null>(null);
  const [draft, setDraft] = useState(song.title);
  const ready = song.status === "done";
  const busy = !ready && song.status !== "failed" && song.status !== "cancelled";
  const unplayed = ready && song.playCount === 0;
  const eta = useJobEta(song.jobId, busy);
  const live = useSongStream(song);
  const playable = ready || !!live;

  const onRowClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, input, label, [role=menu]")) return;
    if (e.shiftKey && anySelected) {
      rangeTo(song.id, queue().map((s) => s.id));
      return;
    }
    if (playable && !anySelected && isMobile()) onPlay();
    else showDetails(song);
  };

  const onSelectClick = (e: MouseEvent<HTMLInputElement>) => {
    if (e.shiftKey) rangeTo(song.id, queue().map((s) => s.id));
    else toggleSelected(song.id);
  };

  const canCreate = useSees()("create");
  const onPlay = () => {
    if (!playable) return;
    if (current) toggle();
    else play(song, queue().filter((s) => s.status === "done" || s.id === song.id));
  };

  const commitTitle = () => {
    setEditing(false);
    const title = draft.trim();
    if (title && title !== song.title) patch.mutate({ id: song.id, patch: { title } });
    else setDraft(song.title);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") commitTitle();
    if (e.key === "Escape") {
      setDraft(song.title);
      setEditing(false);
    }
  };

  const remix = () => {
    void loadSong(song).then(
      (full) => {
        guardedAttach(full, "cover");
        void navigate("/create");
      },
      (err: Error) => toast.error(err.message),
    );
  };

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        role="group"
        aria-label={song.title}
        className={cn("@container group flex shrink-0 items-center justify-between gap-2 rounded-[1.25rem] p-3 max-md:py-2.5 transition-colors [contain-intrinsic-size:auto_110px] [content-visibility:auto] hover:bg-background-fog-thin animate-fade-in data-popup-open:bg-background-fog-thin", (current || inDetails) && "bg-background-fog-thin", song.disliked && "opacity-60")}
        onClick={onRowClick}
        onPointerEnter={() => setMenu((m) => m ?? "ready")}
        onFocus={() => setMenu((m) => m ?? "ready")}
        onDoubleClick={onPlay}
        onMouseDown={(e) => e.shiftKey && e.preventDefault()}
      >
      <div className="flex min-w-0 flex-1 items-center gap-3 @lg:gap-4">
        <div className="relative -mr-3 -ml-2 size-4 shrink-0">
          {unplayed && <span aria-label="Not played yet" role="img" className={cn("absolute inset-0 m-auto size-2 rounded-full bg-accent-brand transition-opacity group-hover:opacity-0", anySelected && "opacity-0")} />}
          <label className={cn("absolute inset-0 flex items-center justify-center transition-opacity", anySelected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100")}>
            <input type="checkbox" checked={selected} onClick={onSelectClick} onChange={() => undefined} aria-label={`Select ${song.title}`} className="size-4 cursor-pointer accent-accent-brand" />
          </label>
        </div>
        <button
          type="button"
          onClick={onPlay}
          disabled={!playable}
          aria-label={isPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
          className="relative size-18 shrink-0 overflow-hidden rounded-xl @lg:size-21.5 outline-none ring-1 ring-border-primary ring-inset focus-visible:ring-2 focus-visible:ring-border-focus/60"
        >
          <img src={songArtUrl(song.artSeed)} alt="" className={cn("size-full object-cover", busy && !eta && "animate-shimmer")} />
          {busy && eta && <ProgressRing eta={eta} song={song} />}
          {playable && (
            <span className={cn("absolute inset-0 z-2 flex items-center justify-center bg-black/50 transition-opacity", isPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
              {isPlaying ? <Pause size={28} fill="currentColor" strokeWidth={0} /> : <Play size={28} fill="currentColor" strokeWidth={0} className="ml-1" />}
            </span>
          )}
          {ready && (
            <span className="absolute right-1 bottom-1 z-3 flex min-h-6 items-center rounded-xl bg-black/15 px-1.5 font-mono text-[10px] tracking-tight text-ink-950 backdrop-blur-xl [text-shadow:0_2px_5px_rgba(0,0,0,0.35)]">
              {formatDuration(song.duration)}
            </span>
          )}
          {live && (
            <span className="absolute right-1 bottom-1 z-3 flex min-h-6 items-center rounded-xl bg-black/40 px-1.5 font-mono text-[10px] tracking-tight text-white backdrop-blur-xl">Streaming</span>
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-2">
            {editing ? (
              <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commitTitle} onKeyDown={onKey} className="h-6 w-64 rounded-md bg-background-fog-thick px-1.5 text-sm font-medium outline-none" />
            ) : (
              <div className="group/title flex min-w-0 items-center gap-1 rounded-md transition-colors hover:bg-background-fog-thin">
                <Link to={`/song/${song.id}`} className="flex min-w-0 text-sm leading-4 font-medium hover:underline" onDoubleClick={(e) => e.stopPropagation()}>
                  {busy ? <ShinyText text={song.title} /> : <span className="truncate">{song.title}</span>}
                </Link>
                <button type="button" aria-label="Edit title" onClick={() => setEditing(true)} className="w-0 overflow-hidden text-foreground-tertiary opacity-0 transition-[width,opacity] group-hover/title:w-5 group-hover/title:opacity-100">
                  <Pencil size={12} strokeWidth={2} />
                </button>
              </div>
            )}
            {song.modelTier && <span className="shrink-0 font-mono text-[10px] uppercase text-foreground-primary @max-xl:hidden">{tierLabel[song.modelTier] ?? song.modelTier}</span>}
            {kindLabel[song.kind] && <span className="shrink-0 rounded-[0.5em] bg-background-fog-thin px-1 text-xs text-foreground-tertiary ring-1 ring-current/40 ring-inset">{songLabel(song) ?? kindLabel[song.kind]}</span>}
          </div>
          <p className={cn("truncate pr-1 text-xs leading-3.5", song.status === "failed" ? "text-accent-error" : "text-foreground-inactive")}>
            {ready ? song.caption || (song.kind === "upload" ? "Imported audio" : "") : song.status === "failed" && song.error ? song.error : (live ? [`${formatDuration(live.seconds)} ready to play`, statusLine(song, eta)].filter(Boolean).join(", ") : null) ?? statusLine(song, eta) ?? (song.kind === "upload" ? uploadStatusLabel : statusLabel)[song.status]}
          </p>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <VoiceChip voiceId={song.voiceId} />
            <Button variant="standard" size="icon-xs" aria-label="Like" onClick={() => patch.mutate({ id: song.id, patch: { liked: !song.liked } })} className={cn(song.liked && "text-accent-brand")}>
              <ThumbsUp size={14} strokeWidth={1.75} fill={song.liked ? "currentColor" : "none"} />
            </Button>
            <Button variant="standard" size="icon-xs" aria-label="Dislike" onClick={() => patch.mutate({ id: song.id, patch: { disliked: !song.disliked } })} className={cn("@max-lg:hidden", song.disliked && "text-accent-brand")}>
              <ThumbsDown size={14} strokeWidth={1.75} fill={song.disliked ? "currentColor" : "none"} />
            </Button>
            {busy && song.jobId && (
              <Button variant="standard" size="icon-xs" aria-label="Cancel this song" title="Cancel this song" disabled={cancel.isPending} onClick={() => song.jobId && cancel.mutate({ jobId: song.jobId, songId: song.id })}>
                <X size={14} strokeWidth={2} />
              </Button>
            )}
            {ready && (
              <a href={`/media/songs/${song.id}.mp3?download`} download aria-label="Download" className="inline-flex size-8 items-center @max-lg:hidden justify-center rounded-full bg-background-tertiary text-foreground-primary hover:bg-ink-200">
                <Download size={14} strokeWidth={1.75} />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {canCreate && (
          <Button variant="standard" size="md" onClick={remix} disabled={!ready || !latentReady(song)} className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-0 group-hover:disabled:opacity-40 @max-3xl:hidden">
            <Wand2 size={16} strokeWidth={1.75} />
            Remix
          </Button>
        )}
        {menu ? (
          <SongMenu song={song} onRename={() => setEditing(true)} contextMenu defaultOpen={menu === "open"} />
        ) : (
          <Button variant="standard" size="icon" aria-label="More options" onClick={() => setMenu("open")}>
            <MoreHorizontal size={16} strokeWidth={1.75} />
          </Button>
        )}
      </div>
      </ContextMenu.Trigger>
    </ContextMenu.Root>
  );
});
