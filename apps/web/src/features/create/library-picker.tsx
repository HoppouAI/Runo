import { useState } from "react";
import { Search } from "lucide-react";
import { isCoverV2, type Song } from "@opensuno/shared";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { formatDuration, songArtUrl } from "@/lib/format";
import { useSongs } from "@/features/songs/use-songs";
import { useDebounced } from "@/lib/use-debounced";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onPick: (song: Song) => void; title?: string; description?: string };

const kindLabel: Partial<Record<Song["kind"], string>> = { upload: "Upload", cover: "Cover", remaster: "Remaster", extend: "Extend", replace: "Edit", sample: "Sample" };

export function LibraryPicker({ open, onOpenChange, onPick, title = "Use a song from your library", description = "Pick the song you want to cover, extend or edit." }: Props) {
  const [search, setSearch] = useState("");
  const query = useDebounced(search, search.trim() ? 180 : 0);
  const songs = useSongs({ search: query, sort: "newest", pageSize: 100 });
  const items = (songs.data?.items ?? []).filter((s) => s.status === "done" && s.hasLatent);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description} className="max-w-lg">
      <label className="flex h-10 items-center gap-2 rounded-full bg-background-fog-thin px-4 text-sm focus-within:bg-background-fog-thick">
        <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
        <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your songs" aria-label="Search your songs" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive" />
      </label>
      <div className="-mx-2 flex max-h-96 flex-col overflow-y-auto px-2">
        {items.length === 0 && !songs.isPending && <p className="px-2 py-8 text-center text-sm text-foreground-tertiary">{search ? "Nothing matches that search." : "No finished songs with saved audio yet."}</p>}
        {items.map((song) => (
          <button
            key={song.id}
            type="button"
            onClick={() => {
              onPick(song);
              onOpenChange(false);
            }}
            className={cn("flex h-14 items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-background-glass-thin", song.disliked && "opacity-60")}
          >
            <img src={songArtUrl(song.artSeed)} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-medium">{song.title}</span>
                {kindLabel[song.kind] && <span className="shrink-0 rounded-[0.5em] bg-background-fog-thin px-1 text-xs text-foreground-tertiary ring-1 ring-current/40 ring-inset">{isCoverV2(song) ? "Cover V2" : kindLabel[song.kind]}</span>}
              </span>
              <span className="truncate text-xs text-foreground-tertiary">{song.caption || "No style"}</span>
            </span>
            <span className="shrink-0 font-mono text-xs text-foreground-tertiary">{formatDuration(song.duration)}</span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}
