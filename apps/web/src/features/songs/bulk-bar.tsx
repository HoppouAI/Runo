import { useState } from "react";
import { AudioLines, Download, FolderInput, ListPlus, RotateCcw, ThumbsUp, Trash2, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { downloadSongs } from "@/features/downloads/archive-tray";
import { useSees } from "@/features/auth/use-parts";
import { AddToPlaylistDialog } from "@/features/library/add-to-playlist-dialog";
import { useBulkSongs } from "@/features/library/use-playlists";
import { useProjects } from "@/features/studio/project-list";
import { useIsMobile } from "@/lib/use-mobile";
import { useSelection } from "./selection-store";
import { studioItems } from "./to-studio";
import { useWorkspaces } from "./use-songs";

const wide = "sr-only @[44rem]:not-sr-only";

export function BulkBar({ trash = false }: { trash?: boolean }) {
  const ids = useSelection((s) => s.ids);
  const clear = useSelection((s) => s.clear);
  const bulk = useBulkSongs();
  const workspaces = useWorkspaces();
  const sees = useSees();
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const studio = !useIsMobile() && !trash && sees("studio");
  const projects = useProjects(studio && ids.length > 0).data ?? [];
  if (ids.length === 0) return null;
  const label = ids.length === 1 ? "1 selected" : `${ids.length} selected`;

  const run = (action: "trash" | "restore" | "delete" | "like" | "move", message: string, workspaceId?: string) => {
    bulk.mutate(
      { ids, action, workspaceId },
      {
        onSuccess: () => {
          toast.success(message);
          clear();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <div className="pointer-events-none @container absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 animate-pop-in">
      <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-border-primary bg-background-tertiary/95 p-1.5 pl-4 shadow-2xl backdrop-blur-xl @[44rem]:gap-2">
        <span className="mr-1 text-sm @[44rem]:mr-2 font-medium whitespace-nowrap">{label}</span>
        {trash ? (
          <>
            <Button variant="standard" size="sm" onClick={() => run("restore", "Restored")}>
              <RotateCcw size={14} strokeWidth={1.75} />
              Restore
            </Button>
            <Button variant="danger" size="sm" onClick={() => run("delete", "Deleted forever")}>
              <XCircle size={14} strokeWidth={1.75} />
              Delete forever
            </Button>
          </>
        ) : (
          <>
            <Button variant="standard" size="sm" title="Like" onClick={() => run("like", "Liked")}>
              <ThumbsUp size={14} strokeWidth={1.75} />
              <span className={wide}>Like</span>
            </Button>
            {sees("library") && (
              <Button variant="standard" size="sm" title="Add to playlist" onClick={() => setPlaylistOpen(true)}>
                <ListPlus size={14} strokeWidth={1.75} />
                <span className={wide}>Add to playlist</span>
              </Button>
            )}
            {studio && (
              <Menu
                side="top"
                align="center"
                items={studioItems(ids, projects)}
                trigger={
                  <Button variant="standard" size="sm" title="Bring into Studio">
                    <AudioLines size={14} strokeWidth={1.75} />
                    <span className={wide}>Studio</span>
                  </Button>
                }
              />
            )}
            <Menu
              side="top"
              align="center"
              items={[
                { label: "MP3", onClick: () => void downloadSongs(ids, "mp3") },
                { label: "WAV", onClick: () => void downloadSongs(ids, "wav") },
              ]}
              trigger={
                <Button variant="standard" size="sm" title="Download">
                  <Download size={14} strokeWidth={1.75} />
                  <span className={wide}>Download</span>
                </Button>
              }
            />
            <Menu
              side="top"
              align="center"
              items={(workspaces.data ?? []).map((w) => ({ label: w.name, onClick: () => run("move", `Moved to ${w.name}`, w.id) }))}
              trigger={
                <Button variant="standard" size="sm" title="Move to">
                  <FolderInput size={14} strokeWidth={1.75} />
                  <span className={wide}>Move to</span>
                </Button>
              }
            />
            <Button variant="danger" size="sm" title="Trash" onClick={() => run("trash", "Moved to trash")}>
              <Trash2 size={14} strokeWidth={1.75} />
              <span className={wide}>Trash</span>
            </Button>
          </>
        )}
        <Button variant="tertiary" size="icon-sm" aria-label="Clear selection" onClick={clear}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <AddToPlaylistDialog open={playlistOpen} onOpenChange={setPlaylistOpen} songIds={ids} onDone={clear} />
    </div>
  );
}
