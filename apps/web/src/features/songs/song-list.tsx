import { useEffect } from "react";
import type { Song, SongQuery } from "@opensuno/shared";
import { EmptyState } from "@/components/ui/panel";
import { SongRow } from "./song-row";
import { useSongs } from "./use-songs";

type Props = {
  query: Partial<SongQuery>;
  emptyTitle?: string;
  emptyBody?: string;
  onPageOverflow?: () => void;
};

export function SongList({ query, emptyTitle = "No songs yet", emptyBody = "Generated songs will show up here.", onPageOverflow }: Props) {
  const { data, isPending, isError, error } = useSongs(query);
  const overflow = !!data && data.items.length === 0 && data.total > 0 && (query.page ?? 1) > 1;
  useEffect(() => {
    if (overflow) onPageOverflow?.();
  }, [overflow, onPageOverflow]);
  if (isPending) return <ListSkeleton />;
  if (isError) return <EmptyState title="Could not load songs" body={error.message} />;
  const items: Song[] = data.items;
  if (items.length === 0) return <EmptyState title={emptyTitle} body={emptyBody} />;
  return (
    <div className="flex flex-col px-4 pb-4">
      {items.map((song) => (
        <SongRow key={song.id} song={song} queue={items} />
      ))}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col px-4">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex h-27.5 items-center gap-4 p-3">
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
