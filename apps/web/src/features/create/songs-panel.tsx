import { ChevronRight as Crumb } from "lucide-react";
import { useWorkspaces } from "@/features/songs/use-songs";
import { SongList } from "@/features/songs/song-list";
import { SongToolbar, useSongListState } from "@/features/songs/song-toolbar";
import { BulkBar } from "@/features/songs/bulk-bar";

export function SongsPanel({ workspaceId }: { workspaceId: string }) {
  const workspaces = useWorkspaces();
  const { state, update, setPage } = useSongListState();
  const workspaceName = workspaces.data?.find((w) => w.id === workspaceId)?.name ?? "My Workspace";

  return (
    <div className="relative flex h-full min-w-0 flex-col">
      <div className="flex h-17 shrink-0 items-center px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-base font-medium">
          <span className="rounded-md px-1 py-0.5 text-foreground-primary">Workspaces</span>
          <Crumb size={16} strokeWidth={2} className="shrink-0 text-foreground-tertiary" />
          <span className="truncate text-foreground-tertiary">{workspaceName}</span>
        </div>
      </div>
      <SongToolbar state={state} onChange={update} onPage={setPage} className="-mt-4" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SongList query={{ workspaceId, ...state, pageSize: 50 }} emptyBody="Describe a song on the left and press Create." onPageOverflow={() => setPage(1)} />
      </div>
      <BulkBar />
    </div>
  );
}
