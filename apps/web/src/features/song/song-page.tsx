import { useState, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { coverLabel, latentReady, mashupSongIds, type Song } from "@runo/shared";
import { ChevronLeft, Download, Pause, Pencil, Play, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useSees } from "@/features/auth/use-parts";
import { usePlayer } from "@/features/player/player-store";
import { useSongStream } from "@/features/player/stream-store";
import { SongMenu } from "@/features/songs/song-menu";
import { SongRow } from "@/features/songs/song-row";
import { usePatchSong, useSong } from "@/features/songs/use-songs";
import { StemsList, stemsOf } from "@/features/stems/stems-list";
import { SongMeta } from "./song-meta";
import { SyncedLyrics } from "./synced-lyrics";
import { guardedAttach } from "@/features/create/overwrite-guard";
import { usePageTitle } from "@/lib/use-page-title";

const kindLabel: Partial<Record<Song["kind"], string>> = { cover: "Cover of", remaster: "Remaster of", extend: "Extension of", replace: "Edit of", edit: "Edit of", stem: "Stem of", layer: "Layered on", sample: "Samples" };

export function SongPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = useSong(id);
  const patch = usePatchSong();
  const sees = useSees();
  const current = usePlayer((s) => s.queue[s.index]?.id === id);
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<"lyrics" | "details">("lyrics");
  const live = useSongStream(detail.data?.song ?? null);
  usePageTitle(detail.data?.song.title ?? (detail.isPending ? "" : "Song not found"));

  if (detail.isPending) return <div className="h-full rounded-xl bg-background-secondary" />;
  if (detail.isError || !detail.data) return <EmptyState title="Song not found" body="It may have been deleted." action={<Link to="/library">Back to library</Link>} />;
  const { song, parent, children } = detail.data;
  const stems = stemsOf(children);
  const others = children.filter((c) => c.kind !== "stem");
  const ready = song.status === "done";
  const playable = ready || !!live;
  const isPlaying = current && playing;

  const onPlay = () => {
    if (!playable) return;
    if (current) toggle();
    else play(song);
  };
  const commitTitle = () => {
    setEditing(false);
    const title = draft.trim();
    if (title && title !== song.title) patch.mutate({ id, patch: { title } });
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") commitTitle();
    if (e.key === "Escape") setEditing(false);
  };
  const remix = () => {
    guardedAttach(song, "cover");
    void navigate("/create");
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto rounded-xl bg-background-secondary">
      <div className="flex items-center gap-2 px-4 pt-4">
        <Button variant="tertiary" size="sm" onClick={() => void navigate(-1)}>
          <ChevronLeft size={16} strokeWidth={2} />
          Back
        </Button>
      </div>
      <div className="flex flex-wrap gap-4 px-4 pt-4 pb-6">
        <button type="button" onClick={onPlay} disabled={!playable} aria-label={isPlaying ? "Pause" : "Play"} className="group relative size-75 shrink-0 overflow-hidden rounded-xl ring-1 ring-border-primary ring-inset outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60">
          <img src={songArtUrl(song.artSeed)} alt="" className={cn("size-full object-cover", !ready && song.status !== "failed" && "animate-shimmer")} />
          {playable && (
            <span className={cn("absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity", isPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
              {isPlaying ? <Pause size={48} fill="currentColor" strokeWidth={0} /> : <Play size={48} fill="currentColor" strokeWidth={0} className="ml-2" />}
            </span>
          )}
        </button>
        <div className="flex min-w-70 flex-1 flex-col gap-3">
          {editing ? (
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commitTitle} onKeyDown={onKey} className="w-full rounded-lg bg-background-fog-thick px-2 font-display font-bold text-4xl leading-tight outline-none" />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(song.title);
                setEditing(true);
              }}
              className="group flex min-w-0 items-center gap-3 text-left font-display font-bold text-4xl leading-tight tracking-tight"
            >
              <span className="truncate">{song.title}</span>
              <Pencil size={18} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )}
          <SongMeta song={song} />
          {parent && kindLabel[song.kind] && (
            <div className="flex max-w-55 flex-col gap-2 rounded-lg bg-background-tertiary px-3 py-3">
              <p className="-mb-1 text-xs leading-4 text-foreground-tertiary">{coverLabel(song) ? `${coverLabel(song)} of` : kindLabel[song.kind]}</p>
              {(mashupSongIds(song).length ? mashupSongIds(song) : [parent.id]).map((sid) => (
                <SourceLink key={sid} id={sid} />
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 pt-1">
            <Button variant="standard" size="icon" aria-label="Like" onClick={() => patch.mutate({ id, patch: { liked: !song.liked } })} className={cn(song.liked && "text-accent-brand")}>
              <ThumbsUp size={16} strokeWidth={1.75} fill={song.liked ? "currentColor" : "none"} />
            </Button>
            <Button variant="standard" size="icon" aria-label="Dislike" onClick={() => patch.mutate({ id, patch: { disliked: !song.disliked } })} className={cn(song.disliked && "text-accent-brand")}>
              <ThumbsDown size={16} strokeWidth={1.75} fill={song.disliked ? "currentColor" : "none"} />
            </Button>
            {ready && (
              <a href={`/media/songs/${song.id}.mp3?download`} download aria-label="Download" className="inline-flex size-10 items-center justify-center rounded-full bg-background-tertiary hover:bg-ink-200">
                <Download size={16} strokeWidth={1.75} />
              </a>
            )}
            <SongMenu song={song} onRename={() => setEditing(true)} />
          </div>
          <div className="flex items-center gap-2">
            {sees("create") && (
              <Button variant="standard" size="lg" onClick={remix} disabled={!ready || !latentReady(song)}>
                <Wand2 size={16} strokeWidth={1.75} />
                Remix
              </Button>
            )}
            <Button variant="primary" size="lg" onClick={onPlay} disabled={!playable} className="px-6">
              {isPlaying ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} />}
            </Button>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4 px-4 pb-8">
        <div role="tablist" className="flex gap-2">
          {(["lyrics", "details"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn("rounded-md px-3 py-2 text-sm font-medium transition-colors", tab === t ? "bg-foreground-primary text-background-primary" : "bg-background-tertiary text-foreground-primary hover:bg-foreground-primary/30")}
            >
              {t === "lyrics" ? "Lyrics" : "Details"}
            </button>
          ))}
        </div>
        {tab === "lyrics" ? (
          <div className="rounded-lg bg-background-primary p-3">
            <SyncedLyrics song={song} className="text-base leading-6" />
          </div>
        ) : (
          <SongMeta song={song} detailed />
        )}
        {stems.length > 0 && <StemsList parent={song} stems={stems} className="mt-4" />}
        {others.length > 0 && (
          <div className="flex flex-col gap-2 pt-4">
            <p className="px-3 text-xs font-medium tracking-wide text-foreground-tertiary uppercase">Made from this song</p>
            {others.map((c) => (
              <SongRow key={c.id} song={c} queue={others} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SourceLink({ id }: { id: string }) {
  const source = useSong(id).data?.song;
  if (!source) return null;
  return (
    <Link to={`/song/${source.id}`} className="flex items-center gap-3">
      <img src={songArtUrl(source.artSeed)} alt="" className="size-10 rounded-md object-cover" />
      <span className="flex min-w-0 flex-col text-xs leading-4">
        <span className="truncate font-medium hover:underline">{source.title}</span>
        <span className="text-foreground-tertiary">{formatDuration(source.duration)}</span>
      </span>
    </Link>
  );
}
