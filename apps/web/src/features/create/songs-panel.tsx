import { useState } from "react";
import { ChevronRight as Crumb } from "lucide-react";
import type { Workspace } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import { useCreateStore } from "@/features/create/create-store";
import { useWorkspaces } from "@/features/songs/use-songs";
import { SongList } from "@/features/songs/song-list";
import { SongToolbar, useSongListState } from "@/features/songs/song-toolbar";
import { BulkBar } from "@/features/songs/bulk-bar";
import { WorkspaceList } from "@/features/workspaces/workspace-list";

export function SongsPanel({ workspaceId }: { workspaceId: string }) {
  const workspaces = useWorkspaces();
  const setCreate = useCreateStore((s) => s.set);
  const [view, setView] = useState<"songs" | "workspaces">("songs");
  const { state, extra, update, setPage, loadMore } = useSongListState();
  const workspaceName = workspaces.data?.find((w) => w.id === workspaceId)?.name ?? "My Workspace";

  const pick = (w: Workspace) => {
    setCreate({ workspaceId: w.id });
    setView("songs");
  };

  return (
    <div className="relative flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-base font-medium">
          <button
            type="button"
            onClick={() => setView("workspaces")}
            aria-pressed={view === "workspaces"}
            className={cn("rounded-md px-1 py-0.5 transition-colors outline-none hover:bg-background-glass-thin focus-visible:ring-2 focus-visible:ring-border-focus/60", view === "workspaces" ? "text-foreground-tertiary" : "text-foreground-primary")}
          >
            Workspaces
          </button>
          <Crumb size={16} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
          <button
            type="button"
            onClick={() => setView("songs")}
            className={cn("min-w-0 truncate rounded-md px-1 py-0.5 transition-colors outline-none hover:bg-background-glass-thin focus-visible:ring-2 focus-visible:ring-border-focus/60", view === "songs" ? "text-foreground-tertiary" : "text-foreground-primary")}
          >
            {workspaceName}
          </button>
        </div>
      </div>
      {view === "workspaces" ? (
        <WorkspaceList currentId={workspaceId} onSelect={pick} />
      ) : (
        <>
          <SongToolbar state={state} onChange={update} onPage={setPage} shownPage={state.page + extra} className="-mt-4" />
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SongList query={{ workspaceId, ...state, pageSize: 50 }} extra={extra} onLoadMore={loadMore} emptyBody="Describe a song on the left and press Create." onPageOverflow={() => setPage(1)} />
          </div>
          <BulkBar />
        </>
      )}
    </div>
  );
}
