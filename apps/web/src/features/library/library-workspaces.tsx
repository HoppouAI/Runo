import { useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { Archive, ArchiveRestore, Folder, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import type { Workspace } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { EmptyState } from "@/components/ui/panel";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useCreateStore } from "@/features/create/create-store";
import { useWorkspaceMutations, useWorkspaces } from "@/features/songs/use-songs";

function WorkspaceRow({ workspace, onRename }: { workspace: Workspace; onRename: () => void }) {
  const navigate = useNavigate();
  const { patch, remove } = useWorkspaceMutations();
  const setCreate = useCreateStore((s) => s.set);
  const isDefault = workspace.id === "default";

  const open = () => {
    setCreate({ workspaceId: workspace.id });
    void navigate("/create");
  };

  return (
    <div className={cn("group flex h-18 items-center gap-4 rounded-[1.25rem] p-3 transition-colors hover:bg-background-fog-thin", workspace.archived && "opacity-60")}>
      <button type="button" onClick={open} className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-background-tertiary text-foreground-secondary">
        <Folder size={20} strokeWidth={1.5} />
      </button>
      <button type="button" onClick={open} className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className="truncate">{workspace.name}</span>
          {isDefault && <span className="rounded-[0.5em] bg-background-fog-thin px-1 text-xs text-foreground-tertiary ring-1 ring-current/40 ring-inset">Default</span>}
          {workspace.archived && <span className="rounded-[0.5em] bg-background-fog-thin px-1 text-xs text-foreground-tertiary ring-1 ring-current/40 ring-inset">Archived</span>}
        </span>
        <span className="text-xs text-foreground-inactive">
          {workspace.songCount === 1 ? "1 song" : `${workspace.songCount} songs`}
          {workspace.lastActivityAt ? `, last used ${formatRelative(workspace.lastActivityAt)}` : ""}
        </span>
      </button>
      <Menu
        items={[
          { label: "Open in Create", icon: <Plus />, onClick: open },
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

export function LibraryWorkspaces() {
  const workspaces = useWorkspaces();
  const { create, patch } = useWorkspaceMutations();
  const [dialog, setDialog] = useState<{ mode: "new" } | { mode: "rename"; workspace: Workspace } | null>(null);
  const [name, setName] = useState("");

  const openDialog = (next: NonNullable<typeof dialog>) => {
    setName(next.mode === "rename" ? next.workspace.name : "");
    setDialog(next);
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed || !dialog) return;
    const done = () => setDialog(null);
    if (dialog.mode === "new") create.mutate(trimmed, { onSuccess: done });
    else patch.mutate({ id: dialog.workspace.id, name: trimmed }, { onSuccess: done });
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") submit();
  };

  const items = workspaces.data ?? [];
  const active = items.filter((w) => !w.archived);
  const archived = items.filter((w) => w.archived);

  return (
    <>
      <div className="flex h-18 shrink-0 items-center justify-between gap-2 px-4 pt-4">
        <p className="text-sm text-foreground-tertiary">Workspaces keep projects apart. New songs land in whichever one is picked in Create.</p>
        <Button variant="primary" size="md" onClick={() => openDialog({ mode: "new" })}>
          <Plus size={16} strokeWidth={2} />
          New workspace
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6">
        {workspaces.isError && <EmptyState title="Could not load workspaces" body={workspaces.error.message} />}
        {active.map((w) => (
          <WorkspaceRow key={w.id} workspace={w} onRename={() => openDialog({ mode: "rename", workspace: w })} />
        ))}
        {archived.length > 0 && (
          <>
            <p className="mt-6 mb-2 px-3 text-xs font-medium tracking-wide text-foreground-tertiary uppercase">Archived</p>
            {archived.map((w) => (
              <WorkspaceRow key={w.id} workspace={w} onRename={() => openDialog({ mode: "rename", workspace: w })} />
            ))}
          </>
        )}
      </div>
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        title={dialog?.mode === "rename" ? "Rename workspace" : "New workspace"}
        footer={
          <>
            <Button variant="tertiary" size="md" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="md" onClick={submit} disabled={!name.trim() || create.isPending || patch.isPending}>
              {dialog?.mode === "rename" ? "Save" : "Create"}
            </Button>
          </>
        }
      >
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKey} placeholder="Workspace name" maxLength={120} />
      </Dialog>
    </>
  );
}
