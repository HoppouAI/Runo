import { Link } from "react-router";
import { Check, Loader2, Pause, Play } from "lucide-react";
import type { ScoreRevision, Song } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import { formatDuration, formatRelative, songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { useSong } from "@/features/songs/use-songs";

type Version = { song: Song; revisionId: string | null };
type Props = { versions: Version[]; revisions: ScoreRevision[]; baseId: string; onBase: (id: string) => void };

const busy = new Set<Song["status"]>(["queued", "planning", "generating", "finishing"]);

function VersionRow({ index, song: stale, revision, selected, onSelect }: { index: number; song: Song; revision: ScoreRevision | null; selected: boolean; onSelect: () => void }) {
  const song = useSong(stale.id).data?.song ?? stale;
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const ready = song.status === "done";
  const onPlay = () => {
    const player = usePlayer.getState();
    if (current) player.toggle();
    else player.play(song);
  };
  return (
    <li className={cn("flex items-center gap-3 rounded-2xl p-2 transition-colors", selected ? "bg-background-glass-thick" : "hover:bg-background-glass-thin")}>
      <button type="button" onClick={onPlay} disabled={!ready} aria-label={current && playing ? "Pause" : `Play version ${index + 1}`} className="group relative size-12 shrink-0 overflow-hidden rounded-xl">
        <img src={songArtUrl(song.artSeed)} alt="" className={cn("size-full object-cover", busy.has(song.status) && "animate-shimmer")} />
        {ready && (
          <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", current && playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
            {current && playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
          </span>
        )}
      </button>
      <button type="button" onClick={onSelect} disabled={!ready} className="flex min-w-0 flex-1 flex-col text-left disabled:cursor-default">
        <span className="flex min-w-0 items-center gap-2 text-sm">
          <span className="shrink-0 font-mono text-xs text-foreground-tertiary">v{index + 1}</span>
          <span className="truncate">{song.title}</span>
        </span>
        <span className="line-clamp-2 text-xs wrap-anywhere text-foreground-tertiary">
          {busy.has(song.status) ? (
            <span className="inline-flex items-center gap-1">
              <Loader2 size={11} className="animate-spin" />
              Rendering
            </span>
          ) : song.status === "failed" ? (
            <span className="text-accent-error">{song.error || "Failed"}</span>
          ) : revision ? (
            revision.feedback
          ) : (
            `Original, ${formatDuration(song.duration)}, ${formatRelative(song.createdAt)}`
          )}
        </span>
      </button>
      {selected ? (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background-button-primary text-foreground-button-primary" title="Next edit starts from this version">
          <Check size={14} strokeWidth={2.5} />
        </span>
      ) : (
        <Link to={`/song/${song.id}`} className="shrink-0 px-1 text-xs text-foreground-tertiary hover:text-foreground-primary">
          Open
        </Link>
      )}
    </li>
  );
}

export function VersionList({ versions, revisions, baseId, onBase }: Props) {
  return (
    <ol className="flex flex-col gap-1">
      {versions.map((v, i) => (
        <VersionRow key={v.song.id} index={i} song={v.song} revision={revisions.find((r) => r.id === v.revisionId) ?? null} selected={v.song.id === baseId} onSelect={() => onBase(v.song.id)} />
      ))}
    </ol>
  );
}
