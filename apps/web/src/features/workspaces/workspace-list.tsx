import { useState, type KeyboardEvent } from "react";
import { Archive, Plus, Search } from "lucide-react";
import type { Workspace } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/panel";
import { useWorkspaceMutations, useWorkspaces } from "@/features/songs/use-songs";
import { WorkspaceRow } from "./workspace-row";

type DialogState = { mode: "new" } | { mode: "rename"; workspace: Workspace } | null;

export function WorkspaceList({ currentId, onSelect }: { currentId?: string; onSelect: (workspace: Workspace) => void }) {
  const workspaces = useWorkspaces();
  const { create, patch } = useWorkspaceMutations();
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [name, setName] = useState("");

  const openDialog = (next: NonNullable<DialogState>) => {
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

  const needle = search.trim().toLowerCase();
  const items = (workspaces.data ?? []).filter((w) => w.archived === showArchived && w.name.toLowerCase().includes(needle));

  return (
    <>
      <div className="flex h-18 shrink-0 items-center gap-2 px-4 pt-4">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-background-fog-thin px-4 py-2 text-sm focus-within:bg-background-fog-thick">
          <Search size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search workspaces" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground-inactive" />
        </label>
        <Button variant={showArchived ? "primary" : "secondary"} size="sm" aria-pressed={showArchived} title="View archived" onClick={() => setShowArchived((v) => !v)}>
          <Archive size={16} strokeWidth={1.75} />
          Archived
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-4">
        <div className="flex flex-col gap-1 px-4 pb-6">
          {workspaces.isError && <EmptyState title="Could not load workspaces" body={workspaces.error.message} />}
          {!showArchived && (
            <button type="button" onClick={() => openDialog({ mode: "new" })} className="flex w-full items-center gap-4 rounded-2xl p-2 text-left transition-colors outline-none hover:bg-background-fog-thin focus-visible:ring-2 focus-visible:ring-border-focus/60">
              <span className="flex h-12.5 w-15 shrink-0 items-center justify-center rounded-lg bg-background-fog-thick text-foreground-secondary">
                <Plus size={24} strokeWidth={1.75} />
              </span>
              <span className="text-sm font-medium">Create new workspace</span>
            </button>
          )}
          {items.map((w) => (
            <WorkspaceRow key={w.id} workspace={w} current={w.id === currentId} onOpen={() => onSelect(w)} onRename={() => openDialog({ mode: "rename", workspace: w })} />
          ))}
          {workspaces.isSuccess && items.length === 0 && (
            <p className="px-2 py-8 text-center text-sm text-foreground-tertiary">{showArchived ? "No archived workspaces." : "No workspaces match that search."}</p>
          )}
        </div>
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
