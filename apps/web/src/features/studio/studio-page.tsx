import { useState, type DragEvent } from "react";
import { useNavigate } from "react-router";
import { AudioLines, FolderOpen, LoaderCircle, MoreHorizontal, Plus } from "lucide-react";
import type { StudioProjectSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { usePageTitle } from "@/lib/use-page-title";
import { openProject, pickProject, projectFile, say } from "./actions";
import { useProjectActions, useProjects } from "./use-project";

const when = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

export function StudioPage() {
  usePageTitle("Studio");
  const navigate = useNavigate();
  const { data, isLoading, error } = useProjects();
  const { create, rename, duplicate, remove } = useProjectActions();
  const [renaming, setRenaming] = useState<StudioProjectSummary | null>(null);
  const [removing, setRemoving] = useState<StudioProjectSummary | null>(null);
  const start = () => create.mutate({}, { onSuccess: (p) => void navigate(`/studio/${p.id}`), onError: say });
  const projects = data ?? [];
  const [opening, setOpening] = useState("");
  const [dropping, setDropping] = useState(false);
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropping(false);
    const file = Array.from(e.dataTransfer.files).find(projectFile);
    if (file) void openProject(file, setOpening);
    else toast.error("Drop a .bandlab project file here. Audio goes on the timeline of a project");
  };
  return (
    <div
      data-audio-drop
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setDropping(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDropping(false)}
      onDrop={drop}
      className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-8 max-md:px-4", dropping && "bg-background-secondary ring-2 ring-accent-brand ring-inset")}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold">Studio</h1>
            <p className="mt-1 text-sm text-foreground-tertiary">Record, arrange and mix in the browser. Bring in songs from your library or start from nothing.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {opening && (
              <span className="flex items-center gap-2 text-sm text-foreground-secondary tabular-nums" role="status">
                <LoaderCircle size={15} className="animate-spin" /> {opening}
              </span>
            )}
            <Button variant="tertiary" onClick={() => pickProject(setOpening)} disabled={opening !== ""} title="Opens a .bandlab file saved with BandKit">
              <FolderOpen size={17} /> Open project file
            </Button>
            <Button variant="primary" onClick={start} disabled={create.isPending}>
              <Plus size={18} /> New project
            </Button>
          </div>
        </div>
        {error && <p className="text-sm text-accent-error">Your projects could not be loaded. {error.message}</p>}
        {!isLoading && !error && projects.length === 0 && (
          <button type="button" onClick={start} className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border-secondary py-20 text-foreground-secondary hover:border-accent-brand hover:text-foreground-primary">
            <AudioLines size={30} strokeWidth={1.5} />
            <span className="text-sm font-medium">Start your first project</span>
          </button>
        )}
        {projects.length > 0 && (
          <ul className="flex flex-col">
            {projects.map((p) => (
              <li key={p.id} className="group flex items-center gap-4 border-b border-border-primary">
                <button type="button" onClick={() => void navigate(`/studio/${p.id}`)} className="flex min-w-0 flex-1 items-center gap-4 py-4 text-left">
                  <span className="min-w-0 flex-1 truncate text-base font-medium group-hover:text-accent-brand">{p.title}</span>
                  <span className="w-24 text-sm text-foreground-tertiary max-md:hidden">
                    {p.tracks} track{p.tracks === 1 ? "" : "s"}
                  </span>
                  <span className="w-24 font-mono text-xs text-foreground-tertiary max-md:hidden">{Math.round(p.bpm * 100) / 100} bpm</span>
                  <span className="w-28 text-right text-sm text-foreground-tertiary">{when(p.updatedAt)}</span>
                </button>
                <Menu
                  trigger={
                    <Button variant="ghost" size="icon-xs" aria-label={`Options for ${p.title}`}>
                      <MoreHorizontal size={18} />
                    </Button>
                  }
                  items={[
                    { label: "Open", onClick: () => void navigate(`/studio/${p.id}`) },
                    { label: "Rename", onClick: () => setRenaming(p) },
                    { label: "Duplicate", onClick: () => duplicate.mutate(p.id, { onError: say }) },
                    { type: "separator" },
                    { label: "Delete", danger: true, onClick: () => setRemoving(p) },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={renaming !== null} onOpenChange={(o) => !o && setRenaming(null)} title="Rename project">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
            if (renaming && title) rename.mutate({ id: renaming.id, title }, { onError: say });
            setRenaming(null);
          }}
        >
          <Input name="title" autoFocus defaultValue={renaming?.title} maxLength={120} />
          <Button type="submit" variant="primary" className="self-end">
            Rename
          </Button>
        </form>
      </Dialog>
      <Dialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Delete ${removing?.title ?? ""}?`}
        description="The project and the recordings inside it are gone for good. Songs in your library stay."
        footer={
          <>
            <Button variant="tertiary" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (removing) remove.mutate(removing.id, { onError: say });
                setRemoving(null);
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        {null}
      </Dialog>
    </div>
  );
}
