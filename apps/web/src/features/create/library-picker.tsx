import { useEffect, useRef, useState } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { LayoutList, Loader2, Pause, Play, ThumbsUp } from "lucide-react";
import { latentReady, songLabel, type Song, type SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { SegmentedTabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { songArtUrl } from "@/lib/format";
import { usePlayer } from "@/features/player/player-store";
import { FilterMenu } from "@/features/songs/filter-menu";
import { kindLabel, tierLabel } from "@/features/songs/song-row";
import { SearchBox, sortOptions, toggleFlag, useSongListState } from "@/features/songs/song-toolbar";
import { loadSong, usePatchSong, useSongFeed } from "@/features/songs/use-songs";
import { useCreateStore } from "./create-store";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onPick: (song: Song) => void; title?: string; description?: string; audioOnly?: boolean; excludeId?: string; added?: string[] };

type Scope = "workspace" | "everything";

const scopeTabs: { value: Scope; label: string }[] = [
  { value: "workspace", label: "This Workspace" },
  { value: "everything", label: "Everything" },
];

function PickRow({ song, onPick, audioOnly, added }: { song: SongSummary; onPick: () => void; audioOnly?: boolean; added?: boolean }) {
  const current = usePlayer((s) => s.queue[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const play = usePlayer((s) => s.play);
  const toggle = usePlayer((s) => s.toggle);
  const patch = usePatchSong();
  const ready = song.status === "done" && (audioOnly || latentReady(song));
  const label = kindLabel[song.kind] ? (songLabel(song) ?? kindLabel[song.kind]) : null;
  return (
    <div className={cn("flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-background-glass-thin", song.disliked && "opacity-60")}>
      <button type="button" disabled={song.status !== "done"} onClick={() => (current ? toggle() : play(song))} aria-label={current && playing ? `Pause ${song.title}` : `Play ${song.title}`} className="group relative size-12 shrink-0 overflow-hidden rounded-lg">
        <img src={songArtUrl(song.artSeed)} alt="" className="size-full object-cover" />
        <span className={cn("absolute inset-0 flex items-center justify-center bg-black/35 transition-opacity", current && playing ? "opacity-100" : "opacity-80 group-hover:opacity-100")}>
          {current && playing ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
        </span>
      </button>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{song.title}</span>
          {song.modelTier && <span className="shrink-0 font-mono text-[10px] text-accent-brand uppercase">{tierLabel[song.modelTier] ?? song.modelTier}</span>}
          {label && <span className="shrink-0 text-[10px] tracking-[0.08em] text-foreground-tertiary uppercase">{label}</span>}
        </span>
        <span className="truncate text-xs text-foreground-tertiary">{song.caption || "No style"}</span>
      </span>
      <Button variant="standard" size="icon-xs" aria-label={song.liked ? "Unlike" : "Like"} onClick={() => patch.mutate({ id: song.id, patch: { liked: !song.liked } })} className={cn(song.liked && "text-accent-brand")}>
        <ThumbsUp size={14} strokeWidth={1.75} fill={song.liked ? "currentColor" : "none"} />
      </Button>
      <Button variant="standard" size="sm" disabled={!ready || added} onClick={onPick} title={ready ? undefined : "This song has no saved audio to reuse yet"}>
        {added === undefined ? "Select" : added ? "Added" : "Add"}
      </Button>
    </div>
  );
}

export function LibraryPicker({ open, onOpenChange, onPick, title = "Use a song from your library", description, audioOnly, excludeId, added }: Props) {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const [scope, setScope] = useState<Scope>("workspace");
  const { state, update } = useSongListState();
  const query = { ...state, workspaceId: scope === "workspace" ? workspaceId : undefined, pageSize: 50 };
  const feed = useSongFeed(query);
  const items = (feed.data?.pages ?? []).flatMap((p) => p.items).filter((s) => s.status === "done" && s.id !== excludeId);
  const liked = state.flags.includes("liked");
  const end = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;

  useEffect(() => {
    const el = end.current;
    if (!el || !open) return;
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && hasNextPage && !isFetchingNextPage) void fetchNextPage();
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [open, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label={title} className="h-[min(44rem,90dvh)] max-w-xl gap-4 rounded-[2rem] border border-border-primary pt-5">
      <div className="relative flex min-h-10 flex-col items-center justify-center px-14 text-center">
        <BaseDialog.Title className="text-lg font-medium">{title}</BaseDialog.Title>
        {description && <BaseDialog.Description className="text-xs text-foreground-tertiary">{description}</BaseDialog.Description>}
        <DialogClose className="absolute top-0 right-4" />
      </div>
      <SegmentedTabs variant="underline" ariaLabel="Where to look" value={scope} onChange={setScope} tabs={scopeTabs} className="px-4 [&_[role=tab]]:flex-1 [&_[role=tablist]]:border-b-0" />
      <div className="flex flex-col gap-3 px-4">
        <SearchBox value={state.search} onCommit={(search) => update({ search })} placeholder="Search for a song" />
        <div className="flex items-center gap-2">
          <FilterMenu state={state} onChange={update} />
          <Select ariaLabel="Sort" variant="standard" value={state.sort} onChange={(sort) => update({ sort })} options={sortOptions} icon={<LayoutList />} />
          <Button variant={liked ? "primary" : "standard"} size="icon" aria-label="Only liked songs" aria-pressed={liked} onClick={() => update({ flags: toggleFlag(state.flags, "liked") })}>
            <ThumbsUp size={16} strokeWidth={1.75} fill={liked ? "currentColor" : "none"} />
          </Button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        {items.map((song) => (
          <PickRow
            key={song.id}
            song={song}
            audioOnly={audioOnly}
            added={added?.includes(song.id)}
            onPick={() => {
              void loadSong(song).then(onPick, (err: Error) => toast.error(err.message));
              if (!added) onOpenChange(false);
            }}
          />
        ))}
        {items.length === 0 && !feed.isPending && <p className="px-2 py-10 text-center text-sm text-foreground-tertiary">{state.search ? "Nothing matches that search." : "No finished songs here yet."}</p>}
        {(feed.isPending || isFetchingNextPage) && <Loader2 size={18} className="mx-auto my-4 animate-spin text-foreground-tertiary" />}
        <div ref={end} className="h-px shrink-0" />
      </div>
    </DialogShell>
  );
}
