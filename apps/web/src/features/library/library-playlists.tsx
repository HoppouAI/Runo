import { useState } from "react";
import { Link } from "react-router";
import { ListMusic, Plus, Search } from "lucide-react";
import type { Playlist } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { useCreatePlaylist, usePlaylists } from "./use-playlists";

export function PlaylistCover({ seeds, className }: { seeds: string[]; className?: string }) {
  if (seeds.length === 0) {
    return (
      <div className={cn("flex items-center justify-center bg-linear-to-br from-background-quaternary to-background-secondary text-foreground-tertiary", className)}>
        <ListMusic size={40} strokeWidth={1.25} />
      </div>
    );
  }
  if (seeds.length < 4) return <img src={songArtUrl(seeds[0] as string)} alt="" className={cn("object-cover", className)} />;
  return (
    <div className={cn("grid grid-cols-2 grid-rows-2", className)}>
      {seeds.slice(0, 4).map((seed, i) => (
        <img key={i} src={songArtUrl(seed)} alt="" className="size-full object-cover" />
      ))}
    </div>
  );
}

function PlaylistTile({ playlist }: { playlist: Playlist }) {
  return (
    <Link to={`/playlist/${playlist.id}`} className="group flex min-w-0 flex-col gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60">
      <div className="relative aspect-square overflow-hidden rounded-xl ring-1 ring-border-primary ring-inset">
        <PlaylistCover seeds={playlist.coverSeeds} className="size-full transition-transform duration-300 group-hover:scale-105" />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-0.5">
        <span className="truncate text-base font-medium">{playlist.name}</span>
        <span className="text-sm text-foreground-tertiary">{playlist.songCount === 1 ? "1 song" : `${playlist.songCount} songs`}</span>
      </div>
    </Link>
  );
}

export function NewPlaylistDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useCreatePlaylist();
  const [name, setName] = useState("");
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(
      { name: trimmed },
      {
        onSuccess: () => {
          setName("");
          onOpenChange(false);
        },
      },
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New playlist"
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={!name.trim() || create.isPending}>
            Create
          </Button>
        </>
      }
    >
      <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="Playlist name" maxLength={120} />
    </Dialog>
  );
}

export function LibraryPlaylists() {
  const playlists = usePlaylists();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const items = (playlists.data ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      <div className="flex h-18 shrink-0 items-center gap-2 px-4 pt-4">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-background-fog-thin px-4 py-2 text-sm focus-within:bg-background-fog-thick">
          <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for a playlist" aria-label="Search for a playlist" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive" />
        </label>
        <Button variant="primary" size="md" className="h-10 p-2.5 text-xs" aria-pressed>
          All playlists
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6">
        {playlists.isError ? (
          <EmptyState title="Could not load playlists" body={playlists.error.message} />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3 md:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] md:gap-4">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex aspect-square flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-secondary text-foreground-tertiary transition-colors hover:border-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary"
            >
              <Plus size={28} strokeWidth={1.5} />
              <span className="text-sm font-medium">New Playlist</span>
            </button>
            {items.map((p) => (
              <PlaylistTile key={p.id} playlist={p} />
            ))}
          </div>
        )}
      </div>
      <NewPlaylistDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
