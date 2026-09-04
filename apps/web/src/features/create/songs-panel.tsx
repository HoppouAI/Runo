import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronRight as Crumb, LayoutList, Search, SlidersHorizontal } from "lucide-react";
import type { SongFilter, SongSort } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { useWorkspaces } from "@/features/songs/use-songs";
import { SongList } from "@/features/songs/song-list";

const sortOptions: { value: SongSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "title", label: "Title" },
  { value: "duration", label: "Longest" },
  { value: "liked", label: "Liked first" },
];

const quickFilters: { value: SongFilter; label: string }[] = [
  { value: "liked", label: "Liked" },
  { value: "covers", label: "Covers" },
  { value: "extensions", label: "Edits" },
];

export function SongsPanel({ workspaceId }: { workspaceId: string }) {
  const workspaces = useWorkspaces();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SongSort>("newest");
  const [filter, setFilter] = useState<SongFilter>("all");
  const [hideDisliked, setHideDisliked] = useState(true);
  const [page, setPage] = useState(1);
  const workspaceName = workspaces.data?.find((w) => w.id === workspaceId)?.name ?? "My Workspace";
  const pageSize = 50;

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-base font-medium">
          <span className="rounded-md px-1 py-0.5 text-foreground-primary">Workspaces</span>
          <Crumb size={16} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
          <span className="truncate text-foreground-tertiary">{workspaceName}</span>
        </div>
      </div>

      <div className="-mt-4 flex h-18 shrink-0 items-center gap-2 overflow-x-auto px-4 pt-4 whitespace-nowrap scrollbar-hide">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-background-fog-thin px-4 py-2 text-sm focus-within:bg-background-fog-thick">
          <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search"
            aria-label="Search songs"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive"
          />
        </label>
        <Button variant={hideDisliked ? "primary" : "standard"} size="md" onClick={() => setHideDisliked((v) => !v)} className="whitespace-nowrap">
          <SlidersHorizontal size={16} strokeWidth={1.75} />
          {hideDisliked ? "Filters (1)" : "Filters"}
        </Button>
        <Select ariaLabel="Sort" variant="standard" value={sort} onChange={setSort} options={sortOptions} icon={<LayoutList />} />
        {quickFilters.map((f) => (
          <Button
            key={f.value}
            variant={filter === f.value ? "primary" : "secondary"}
            size="md"
            className="h-10 p-2.5 text-xs"
            aria-pressed={filter === f.value}
            onClick={() => {
              setFilter(filter === f.value ? "all" : f.value);
              setPage(1);
            }}
          >
            {f.label}
          </Button>
        ))}
        <div className="ml-auto flex items-center gap-2 text-xs">
          <Button variant="standard" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="p-2.5">
            <ChevronLeft size={16} strokeWidth={2} />
          </Button>
          <input
            aria-label="Current page number"
            value={page}
            onChange={(e) => setPage(Math.max(1, Number(e.target.value) || 1))}
            className={cn("h-10 w-13.5 rounded-full border border-border-primary bg-background-primary text-center text-xs font-medium outline-none focus:border-accent-brand")}
          />
          <Button variant="standard" size="icon" aria-label="Next page" onClick={() => setPage((p) => p + 1)} className="p-2.5">
            <ChevronRight size={16} strokeWidth={2} />
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <SongList query={{ workspaceId, filter, search, sort, hideDisliked, page, pageSize }} emptyBody="Describe a song on the left and press Create." onPageOverflow={() => setPage(1)} />
      </div>
    </div>
  );
}
