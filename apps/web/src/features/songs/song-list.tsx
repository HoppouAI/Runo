import { useCallback, useEffect, useMemo, useRef } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import type { SongQuery, SongSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { SongRow } from "./song-row";
import { useSongFeed } from "./use-songs";

type Props = {
  query: Partial<SongQuery>;
  extra?: number;
  onLoadMore?: () => void;
  emptyTitle?: string;
  emptyBody?: string;
  onPageOverflow?: () => void;
};

function scrollParent(el: HTMLElement | null) {
  for (let node = el?.parentElement ?? null; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "auto" || overflow === "scroll") return node;
  }
  return null;
}

export function SongList({ query, extra = 0, onLoadMore, emptyTitle = "No songs yet", emptyBody = "Generated songs will show up here.", onPageOverflow }: Props) {
  const feed = useSongFeed(query);
  const { data, isPending, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage, isPlaceholderData } = feed;
  const rootRef = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(query);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: SongSummary[] = [];
    for (const page of data?.pages ?? []) {
      for (const song of page.items) {
        if (seen.has(song.id)) continue;
        seen.add(song.id);
        out.push(song);
      }
    }
    return out;
  }, [data]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const getQueue = useCallback(() => itemsRef.current, []);

  const total = data?.pages[0]?.total ?? 0;
  const loaded = data?.pages.length ?? 0;
  const overflow = !!data && items.length === 0 && total > 0 && (query.page ?? 1) > 1;

  useEffect(() => {
    if (overflow) onPageOverflow?.();
  }, [overflow, onPageOverflow]);

  useEffect(() => {
    scrollParent(rootRef.current)?.scrollTo({ top: 0 });
  }, [key]);

  useEffect(() => {
    if (!isPlaceholderData && loaded > 0 && loaded < extra + 1 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [isPlaceholderData, loaded, extra, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isPending) return <ListSkeleton rows={6} />;
  if (isError) return <EmptyState title="Could not load songs" body={error.message} />;
  if (items.length === 0) return <EmptyState title={emptyTitle} body={emptyBody} />;

  return (
    <div ref={rootRef} className="flex flex-col px-4 pb-4">
      <div className={cn("flex flex-col transition-opacity duration-150", isPlaceholderData && "opacity-60")}>
        {items.map((song) => (
          <SongRow key={song.id} song={song} queue={getQueue} />
        ))}
      </div>
      {isFetchingNextPage && <ListSkeleton rows={2} flush />}
      {hasNextPage && !isFetchingNextPage && onLoadMore && (
        <div className="flex flex-col items-center gap-1.5 pt-4 pb-2">
          <Button variant="secondary" size="md" onClick={onLoadMore} disabled={isPlaceholderData} className="gap-1.5">
            {isPlaceholderData ? <Loader2 size={16} className="animate-spin" /> : <ChevronDown size={16} strokeWidth={2} />}
            Load more
          </Button>
          <span className="text-xs text-foreground-tertiary tabular-nums">
            {items.length} of {total} loaded
          </span>
        </div>
      )}
    </div>
  );
}

function ListSkeleton({ rows, flush }: { rows: number; flush?: boolean }) {
  return (
    <div className={cn("flex flex-col", !flush && "px-4")}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-27.5 animate-pulse items-center gap-4 p-3">
          <div className="size-21.5 rounded-xl bg-background-glass-thin" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/4 rounded bg-background-glass-thin" />
            <div className="h-2.5 w-1/2 rounded bg-background-glass-thin" />
            <div className="h-7 w-24 rounded-full bg-background-glass-thin" />
          </div>
        </div>
      ))}
    </div>
  );
}
