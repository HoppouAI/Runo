import { Archive, ArchiveRestore, FolderOpen, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { Workspace } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { CountUp } from "@/components/ui/count-up";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatRelative, songArtUrl } from "@/lib/format";
import { useWorkspaceMutations } from "@/features/songs/use-songs";

type Props = { workspace: Workspace; current: boolean; onOpen: () => void; onRename: () => void };

export function WorkspaceRow({ workspace, current, onOpen, onRename }: Props) {
  const { patch, remove } = useWorkspaceMutations();
  const isDefault = workspace.id === "default";

  return (
    <div className={cn("group flex w-full items-center gap-4 rounded-2xl p-2 transition-colors hover:bg-background-fog-thin", current && "bg-background-fog-thin")}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-4 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60">
        <img src={songArtUrl(workspace.coverSeed ?? workspace.id)} alt="" className="h-12.5 w-15 shrink-0 rounded-lg object-cover transition-[filter] group-hover:brightness-75" />
        <span className="flex min-w-0 flex-col">
          <span className={cn("flex items-center gap-1.5 text-sm font-medium", current ? "text-accent-brand" : "text-foreground-primary")}>
            <span className="truncate">{workspace.name}</span>
            {isDefault && <span className="rounded-[0.5em] bg-background-fog-thin px-1 text-xs font-normal text-foreground-tertiary ring-1 ring-current/40 ring-inset">Default</span>}
          </span>
          <span className="truncate text-xs text-foreground-secondary">
            <CountUp to={workspace.songCount} from={0} duration={0.8} /> {workspace.songCount === 1 ? "song" : "songs"}
            {workspace.lastActivityAt ? ` · ${formatRelative(workspace.lastActivityAt)}` : ""}
          </span>
        </span>
      </button>
      <Menu
        items={[
          { label: "Open", icon: <FolderOpen />, onClick: onOpen },
          { label: "Rename", icon: <Pencil />, onClick: onRename },
          {
            label: workspace.archived ? "Unarchive" : "Archive",
            icon: workspace.archived ? <ArchiveRestore /> : <Archive />,
            disabled: isDefault,
            onClick: () => patch.mutate({ id: workspace.id, archived: !workspace.archived }),
          },
          { type: "separator" },
          {
            label: "Delete workspace",
            icon: <Trash2 />,
            danger: true,
            disabled: isDefault,
            onClick: () =>
              remove.mutate(workspace.id, {
                onSuccess: () => toast.success("Workspace deleted, its songs moved to My Workspace"),
                onError: (err) => toast.error(err.message),
              }),
          },
        ]}
        trigger={
          <Button variant="standard" size="icon" aria-label="Workspace options" className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100">
            <MoreHorizontal size={16} strokeWidth={1.75} />
          </Button>
        }
      />
    </div>
  );
}
