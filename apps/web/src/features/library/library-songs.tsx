import { useState } from "react";
import { Folder } from "lucide-react";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { SongList } from "@/features/songs/song-list";
import { SongToolbar, useSongListState } from "@/features/songs/song-toolbar";
import { BulkBar } from "@/features/songs/bulk-bar";
import { useSongs, useWorkspaces } from "@/features/songs/use-songs";
import { useBulkSongs } from "./use-playlists";

export function LibrarySongs({ trash = false }: { trash?: boolean }) {
  const { state, extra, update, setPage, loadMore } = useSongListState(trash ? { filter: "trash", hideDisliked: false } : {});
  const workspaces = useWorkspaces();
  const [workspaceId, setWorkspaceId] = useState("all");
  const query = { ...state, workspaceId: workspaceId === "all" ? undefined : workspaceId, pageSize: 50 };
  const list = useSongs(query);
  const bulk = useBulkSongs();
  const workspaceOptions = [{ value: "all", label: "All workspaces" }, ...(workspaces.data ?? []).map((w) => ({ value: w.id, label: w.name }))];

  const emptyAll = () => {
    const ids = list.data?.items.map((s) => s.id) ?? [];
    if (ids.length === 0) return;
    bulk.mutate({ ids, action: "delete" }, { onSuccess: () => toast.success("Trash emptied") });
  };

  return (
    <>
      {trash && (
        <div className="flex h-12 shrink-0 items-center justify-between px-6 pt-2">
          <p className="text-sm text-foreground-tertiary">Songs in the trash stay here until you delete them forever or restore them.</p>
          <Button variant="danger" size="sm" onClick={emptyAll} disabled={!list.data?.items.length || bulk.isPending}>
            Empty trash
          </Button>
        </div>
      )}
      <SongToolbar state={state} onChange={update} onPage={setPage} shownPage={state.page + extra} quickFilters={trash ? [] : undefined} placeholder={trash ? "Search the trash" : "Search"}>
        <Select ariaLabel="Workspace" variant="standard" value={workspaceId} onChange={setWorkspaceId} options={workspaceOptions} icon={<Folder />} />
      </SongToolbar>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SongList
          query={query}
          extra={extra}
          onLoadMore={loadMore}
          emptyTitle={trash ? "The trash is empty" : "No songs yet"}
          emptyBody={trash ? "Songs you move to the trash show up here." : "Head to Create and make something."}
          onPageOverflow={() => setPage(1)}
        />
      </div>
      <BulkBar trash={trash} />
    </>
  );
}
