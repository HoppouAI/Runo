import { useState } from "react";
import { Check, ListMusic, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { useAddToPlaylist, useCreatePlaylist, usePlaylists } from "./use-playlists";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; songIds: string[]; onDone?: () => void };

export function AddToPlaylistDialog({ open, onOpenChange, songIds, onDone }: Props) {
  const playlists = usePlaylists();
  const add = useAddToPlaylist();
  const create = useCreatePlaylist();
  const [added, setAdded] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const label = songIds.length === 1 ? "1 song" : `${songIds.length} songs`;

  const addTo = (id: string, playlistName: string) => {
    if (added.includes(id)) return;
    add.mutate(
      { id, songIds },
      {
        onSuccess: () => {
          setAdded((a) => [...a, id]);
          toast.success(`Added ${label} to ${playlistName}`);
          onDone?.();
        },
      },
    );
  };

  const createAndAdd = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(
      { name: trimmed },
      {
        onSuccess: (playlist) => {
          setName("");
          setCreating(false);
          addTo(playlist.id, playlist.name);
        },
      },
    );
  };

  const close = (next: boolean) => {
    if (!next) {
      setAdded([]);
      setCreating(false);
      setName("");
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={close} title="Add to playlist" description={`Pick where ${label} should go.`}>
      <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
        {creating ? (
          <div className="flex items-center gap-2">
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") createAndAdd();
                if (e.key === "Escape") setCreating(false);
              }}
              placeholder="Playlist name"
            />
            <Button variant="primary" size="md" onClick={createAndAdd} disabled={!name.trim() || create.isPending}>
              Create
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setCreating(true)} className="flex h-14 items-center gap-3 rounded-xl px-2 text-left text-sm font-medium transition-colors hover:bg-background-glass-thin">
            <span className="flex size-10 items-center justify-center rounded-lg border border-dashed border-border-secondary text-foreground-tertiary">
              <Plus size={18} strokeWidth={1.75} />
            </span>
            New playlist
          </button>
        )}
        {playlists.data?.map((p) => {
          const done = added.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={done || add.isPending}
              onClick={() => addTo(p.id, p.name)}
              className={cn("flex h-14 items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-background-glass-thin disabled:opacity-70", done && "bg-background-glass-thin")}
            >
              <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-background-tertiary text-foreground-tertiary">
                {p.coverSeeds[0] ? <img src={songArtUrl(p.coverSeeds[0])} alt="" className="size-full object-cover" /> : <ListMusic size={18} strokeWidth={1.75} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{p.name}</span>
                <span className="text-xs text-foreground-tertiary">{p.songCount === 1 ? "1 song" : `${p.songCount} songs`}</span>
              </span>
              {done && <Check size={16} strokeWidth={2} className="text-accent-brand" />}
            </button>
          );
        })}
        {playlists.data?.length === 0 && !creating && <p className="px-2 py-4 text-center text-sm text-foreground-tertiary">No playlists yet. Make one above.</p>}
      </div>
    </Dialog>
  );
}
