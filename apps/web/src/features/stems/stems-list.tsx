import { useNavigate } from "react-router";
import { Download, Loader2, Pause, Play } from "lucide-react";
import { stemLabels, stemTracks, type Song, type StemTrack } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { useSong } from "@/features/songs/use-songs";
import { SongMenu } from "@/features/songs/song-menu";
import { usePlayer } from "@/features/player/player-store";

const order = (s: Song) => {
  const i = stemTracks.indexOf(s.track as StemTrack);
  return i < 0 ? stemTracks.length : i;
};

export function stemsOf(children: Song[]) {
  return children.filter((s) => s.kind === "stem" && s.status !== "cancelled").sort((a, b) => order(a) - order(b) || a.createdAt.localeCompare(b.createdAt));
}

export function StemsCard({ song, className }: { song: Song; className?: string }) {
  const detail = useSong(song.id);
  const stems = stemsOf(detail.data?.children ?? []);
  if (stems.length === 0) return null;
  return <StemsList parent={song} stems={stems} className={className} />;
}

export function StemsList({ parent, stems, className }: { parent: Song; stems: Song[]; className?: string }) {
  const navigate = useNavigate();
  const ready = stems.filter((s) => s.status === "done");
  return (
    <div className={cn("rounded-2xl bg-background-fog-thin p-4", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-xs leading-4 text-foreground-tertiary">
          Stems <span className="tabular-nums">({ready.length}{ready.length !== stems.length ? ` of ${stems.length}` : ""})</span>
        </div>
        {ready.length > 0 && (
          <a href={`/media/songs/${parent.id}/stems.zip`} download className="inline-flex h-7 items-center gap-1.5 rounded-full bg-background-tertiary px-3 text-xs font-medium text-foreground-primary hover:bg-dumbo-200">
            <Download size={12} strokeWidth={2} />
            Download all
          </a>
        )}
      </div>
      <div className="flex flex-col">
        {stems.map((stem) => (
          <StemRow key={stem.id} stem={stem} queue={ready} onRename={() => void navigate(`/song/${stem.id}`)} />
        ))}
      </div>
    </div>
  );
}

function StemRow({ stem, queue, onRename }: { stem: Song; queue: Song[]; onRename: () => void }) {
  const current = usePlayer((s) => s.queue[s.index]?.id === stem.id);
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const done = stem.status === "done";
  const failed = stem.status === "failed";
  const busy = !done && !failed;
  const active = current && playing;
  const onPlay = () => {
    if (!done) return;
    if (current) toggle();
    else play(stem, queue);
  };
  const label = stemLabels[stem.track as StemTrack] ?? stem.track ?? "Stem";
  return (
    <div className={cn("group/stem -mx-2 flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-background-glass-thin", current && "bg-background-glass-thin")}>
      <button type="button" onClick={onPlay} disabled={!done} aria-label={active ? `Pause ${label}` : `Play ${label}`} className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background-tertiary text-foreground-primary transition-colors hover:bg-dumbo-200 disabled:opacity-50">
        {busy ? <Loader2 size={14} strokeWidth={2} className="animate-spin" /> : active ? <Pause size={14} strokeWidth={0} fill="currentColor" /> : <Play size={14} strokeWidth={0} fill="currentColor" className="ml-0.5" />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col text-xs leading-4">
        <span className={cn("truncate font-medium", failed ? "text-accent-error" : "text-foreground-primary")}>{label}</span>
        <span className="truncate text-foreground-tertiary">{done ? formatDuration(stem.duration) : failed ? stem.error || "Failed" : "Extracting"}</span>
      </div>
      {done && (
        <a href={`/media/songs/${stem.id}.mp3?download`} download aria-label={`Download ${label}`} className="flex size-7 shrink-0 items-center justify-center rounded-full text-foreground-tertiary opacity-0 transition-opacity group-hover/stem:opacity-100 hover:bg-background-glass-thick hover:text-foreground-primary focus-visible:opacity-100">
          <Download size={14} strokeWidth={1.75} />
        </a>
      )}
      <div className="-mr-1 shrink-0">
        <SongMenu song={stem} onRename={onRename} />
      </div>
    </div>
  );
}
