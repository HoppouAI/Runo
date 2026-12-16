import { useState, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowDown, ArrowUp, ChevronLeft, ListMusic, MoreHorizontal, Pencil, Play, Shuffle, Trash2, X } from "lucide-react";
import type { SongSummary as Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { EmptyState } from "@/components/ui/panel";
import { toast } from "@/components/ui/toaster";
import { usePlayer } from "@/features/player/player-store";
import { SongRow } from "@/features/songs/song-row";
import { PlaylistCover } from "@/features/library/library-playlists";
import { useDeletePlaylist, usePatchPlaylist, usePlaylist, useRemoveFromPlaylist, useReorderPlaylist } from "@/features/library/use-playlists";
import { usePageTitle } from "@/lib/use-page-title";

function totalDuration(songs: Song[]) {
  const secs = songs.reduce((sum, s) => sum + s.duration, 0);
  const mins = Math.round(secs / 60);
  return mins >= 60 ? `${Math.floor(mins / 60)} hr ${mins % 60} min` : `${mins} min`;
}

export function PlaylistPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const detail = usePlaylist(id);
  const patch = usePatchPlaylist();
  const remove = useDeletePlaylist();
  const removeSong = useRemoveFromPlaylist();
  const reorder = useReorderPlaylist();
  const playQueue = usePlayer((s) => s.playQueue);
  const toggleShuffle = usePlayer((s) => s.toggleShuffle);
  const shuffle = usePlayer((s) => s.shuffle);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [reordering, setReordering] = useState(false);
  usePageTitle(detail.data?.playlist.name ?? "Playlist");

  if (detail.isPending) return <div className="flex h-full flex-col rounded-xl bg-background-secondary" />;
  if (detail.isError || !detail.data) return <EmptyState title="Playlist not found" body="It may have been deleted." action={<Link to="/library/playlists">Back to playlists</Link>} />;
  const { playlist, songs } = detail.data;
  const ready = songs.filter((s) => s.status === "done");

  const commitName = () => {
    setEditing(false);
    const name = draft.trim();
    if (name && name !== playlist.name) patch.mutate({ id, patch: { name } });
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") commitName();
    if (e.key === "Escape") setEditing(false);
  };
  const playAll = (shuffled: boolean) => {
    if (ready.length === 0) return;
    if (shuffled !== shuffle) toggleShuffle();
    playQueue(ready, shuffled ? Math.floor(Math.random() * ready.length) : 0);
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= songs.length) return;
    const ids = songs.map((s) => s.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved as string);
    reorder.mutate({ id, songIds: ids });
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto rounded-xl bg-background-secondary">
      <div className="flex items-center gap-2 px-4 pt-4">
        <Button variant="tertiary" size="sm" onClick={() => void navigate(-1)}>
          <ChevronLeft size={16} strokeWidth={2} />
          Back
        </Button>
      </div>
      <div className="flex items-end gap-6 px-6 pt-4 pb-6">
        <PlaylistCover seeds={playlist.coverSeeds} className="size-50 shrink-0 overflow-hidden rounded-xl ring-1 ring-border-primary ring-inset" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="text-xs font-medium tracking-wide text-foreground-tertiary uppercase">Playlist</span>
          {editing ? (
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commitName} onKeyDown={onKey} className="w-full rounded-lg bg-background-fog-thick px-2 font-display font-bold text-4xl leading-tight outline-none" />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(playlist.name);
                setEditing(true);
              }}
              className="group flex min-w-0 items-center gap-3 text-left font-display font-bold text-4xl leading-tight tracking-tight"
            >
              <span className="truncate">{playlist.name}</span>
              <Pencil size={18} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          )}
          <p className="text-sm text-foreground-tertiary">
            {songs.length === 1 ? "1 song" : `${songs.length} songs`}
            {songs.length > 0 ? `, ${totalDuration(songs)}` : ""}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <Button variant="primary" size="lg" onClick={() => playAll(false)} disabled={ready.length === 0}>
              <Play size={18} fill="currentColor" strokeWidth={0} />
              Play
            </Button>
            <Button variant="standard" size="lg" onClick={() => playAll(true)} disabled={ready.length === 0}>
              <Shuffle size={16} strokeWidth={1.75} />
              Shuffle
            </Button>
            <Button variant={reordering ? "primary" : "standard"} size="lg" onClick={() => setReordering((v) => !v)} disabled={songs.length < 2}>
              <ListMusic size={16} strokeWidth={1.75} />
              {reordering ? "Done" : "Reorder"}
            </Button>
            <Menu
              items={[
                {
                  label: "Delete playlist",
                  icon: <Trash2 />,
                  danger: true,
                  onClick: () =>
                    remove.mutate(id, {
                      onSuccess: () => {
                        toast.success("Playlist deleted");
                        void navigate("/library/playlists");
                      },
                    }),
                },
              ]}
              trigger={
                <Button variant="standard" size="icon-lg" aria-label="Playlist options">
                  <MoreHorizontal size={18} strokeWidth={1.75} />
                </Button>
              }
            />
          </div>
        </div>
      </div>
      {songs.length === 0 ? (
        <EmptyState title="This playlist is empty" body="Open a song's menu and pick Add to playlist." />
      ) : (
        <div className="flex flex-col px-4 pb-6">
          {songs.map((song, i) => (
            <div key={song.id} className="group/pl flex items-center gap-1">
              {reordering && (
                <div className="flex shrink-0 flex-col gap-1">
                  <Button variant="standard" size="icon-xs" aria-label="Move up" disabled={i === 0 || reorder.isPending} onClick={() => move(i, i - 1)}>
                    <ArrowUp size={14} strokeWidth={2} />
                  </Button>
                  <Button variant="standard" size="icon-xs" aria-label="Move down" disabled={i === songs.length - 1 || reorder.isPending} onClick={() => move(i, i + 1)}>
                    <ArrowDown size={14} strokeWidth={2} />
                  </Button>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <SongRow song={song} queue={songs} />
              </div>
              <Button variant="tertiary" size="icon-xs" aria-label="Remove from playlist" onClick={() => removeSong.mutate({ id, songId: song.id })} className="shrink-0 opacity-0 transition-opacity group-hover/pl:opacity-100 focus-visible:opacity-100">
                <X size={14} strokeWidth={2} />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
