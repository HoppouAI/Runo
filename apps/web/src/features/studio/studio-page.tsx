import { useEffect, useState, type DragEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { AudioLines, ChevronRight, FolderInput, FolderPlus, ListChecks, LoaderCircle, Plus, Trash2 } from "lucide-react";
import type { StudioProjectSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { usePageTitle } from "@/lib/use-page-title";
import { openProject, pickProject, projectFile, say } from "./actions";
import { FolderDialog, type FolderDraft } from "./library/folder-dialog";
import { useDropOn } from "./library/move";
import { FolderCard, GroupBlock, ProjectColumns, ProjectRow } from "./library/rows";
import { SelectBar } from "./library/select-bar";
import { setSelecting, useSelecting } from "./library/selecting";
import { TrashView } from "./library/trash-view";
import { countIn, pathTo, useFolders, useLibraryRefresh } from "./library/use-folders";
import { useOpenedFile } from "./project-file/opened";
import { useProjects } from "./project-list";
import { useProjectActions } from "./use-project";

const small = "max-md:h-9 max-md:flex-1 max-md:bg-background-glass-thin max-md:px-2 max-md:text-[13px]";
const folderLink = (id: string) => (id ? `/studio?folder=${id}` : "/studio");

function Crumb({ id, name, last }: { id: string; name: string; last: boolean }) {
  const drop = useDropOn(id);
  return (
    <Link to={folderLink(id)} {...drop.props} draggable={false} aria-current={last ? "page" : undefined} className={cn("max-w-60 truncate rounded-md px-1.5 py-0.5 hover:text-foreground-primary", last ? "font-medium text-foreground-primary" : "text-foreground-tertiary", drop.over && "ring-2 ring-accent-brand")}>
      {name}
    </Link>
  );
}

export function StudioPage() {
  usePageTitle("Studio");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data, isLoading, error } = useProjects();
  const folders = useFolders().data ?? [];
  const { create, rename } = useProjectActions();
  const [renaming, setRenaming] = useState<StudioProjectSummary | null>(null);
  const [draft, setDraft] = useState<FolderDraft | null>(null);
  useLibraryRefresh();
  const inTrash = params.get("view") === "trash";
  const path = pathTo(folders, params.get("folder") ?? "");
  const folderId = path.at(-1)?.id ?? "";
  const start = () => create.mutate({ folderId }, { onSuccess: (p) => void navigate(`/studio/${p.id}`), onError: say });
  const known = new Set(folders.map((f) => f.id));
  const projects = (data ?? []).map((p) => (known.has(p.folderId) ? p : { ...p, folderId: "" }));
  const here = projects.filter((p) => p.folderId === folderId);
  const inside = folders.filter((f) => f.parentId === folderId);
  const cards = inside.filter((f) => f.kind === "folder");
  const groups = inside.filter((f) => f.kind === "group");
  const listed = [...groups.map((g) => projects.filter((p) => p.folderId === g.id)), here].flat();
  const order = listed.map((p) => p.id);
  const canSelect = !inTrash && listed.length > 0;
  const selecting = useSelecting((s) => s.on) && canSelect;
  useEffect(() => () => setSelecting(false), [folderId, inTrash]);
  const [opening, setOpening] = useState("");
  const [dropping, setDropping] = useState(false);
  const pick = () => pickProject(setOpening, folderId);
  useOpenedFile(setOpening);
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropping(false);
    const file = Array.from(e.dataTransfer.files).find(projectFile);
    if (file) void openProject(file, setOpening, folderId);
    else toast.error("Drop a .runo or .bandlab project file here. Audio goes on the timeline of a project");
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
      className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-10 py-8 max-md:px-4 max-md:py-5", dropping && "bg-background-secondary ring-2 ring-accent-brand ring-inset")}
    >
      <div className="mx-auto flex w-full max-w-[100rem] flex-col gap-8 max-md:gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4 max-md:items-center max-md:gap-3">
          <div>
            <h1 className="font-display text-4xl font-bold max-md:text-3xl">Studio</h1>
            <p className="mt-1 text-sm text-foreground-tertiary max-md:hidden">Record, arrange and mix in the browser. Bring in songs from your library or start from nothing.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 max-md:contents">
            {opening && (
              <span className="flex items-center gap-2 text-sm text-foreground-secondary tabular-nums" role="status">
                <LoaderCircle size={15} className="animate-spin" /> {opening}
              </span>
            )}
            <div className="flex items-center gap-3 max-md:order-2 max-md:w-full max-md:gap-2">
              <Button variant={inTrash ? "secondary" : "tertiary"} className={small} aria-pressed={inTrash} onClick={() => void navigate(inTrash ? "/studio" : "/studio?view=trash")}>
                <Trash2 size={16} /> Trash
              </Button>
              <Menu
                trigger={
                  <Button variant="tertiary" className={small}>
                    <FolderPlus size={17} /> <span className="max-md:hidden">New folder</span>
                    <span className="md:hidden">Folder</span>
                  </Button>
                }
                items={[
                  { label: "Folder", onClick: () => setDraft({ kind: "folder", parentId: folderId }) },
                  { label: "Group", onClick: () => setDraft({ kind: "group", parentId: folderId }) },
                ]}
              />
              <Button variant="tertiary" className={small} onClick={pick} disabled={opening !== ""} title="Opens a .runo or .bandlab file as a new project">
                <FolderInput size={17} /> <span className="max-md:hidden">Import project</span>
                <span className="md:hidden">Import</span>
              </Button>
              {canSelect && (
                <Button variant={selecting ? "secondary" : "tertiary"} className={small} aria-pressed={selecting} onClick={() => setSelecting(!selecting)} title="Move or delete many projects at once">
                  <ListChecks size={17} className="max-md:hidden" /> Select
                </Button>
              )}
            </div>
            <Button variant="primary" className="max-md:order-1 max-md:ml-auto max-md:h-10 max-md:px-4" onClick={start} disabled={create.isPending}>
              <Plus size={18} /> New project
            </Button>
          </div>
        </div>
        {(path.length > 0 || inTrash) && (
          <nav aria-label="Where you are" className="-ml-1.5 flex flex-wrap items-center gap-1 text-sm">
            <Crumb id="" name="Studio" last={false} />
            {inTrash && <ChevronRight size={14} className="text-foreground-tertiary" />}
            {inTrash && <span className="px-1.5 font-medium">Trash</span>}
            {!inTrash &&
              path.map((f, i) => (
                <span key={f.id} className="flex items-center gap-1">
                  <ChevronRight size={14} className="text-foreground-tertiary" />
                  <Crumb id={f.id} name={f.name} last={i === path.length - 1} />
                </span>
              ))}
          </nav>
        )}
        {inTrash ? (
          <TrashView />
        ) : (
          <>
            {error && <p className="text-sm text-accent-error">Your projects could not be loaded. {error.message}</p>}
            {cards.length > 0 && (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3 max-md:grid-cols-1 max-md:gap-2">
                {cards.map((f) => (
                  <FolderCard key={f.id} folder={f} folders={folders} count={countIn(folders, projects, f.id)} to={folderLink(f.id)} onEdit={setDraft} />
                ))}
              </ul>
            )}
            {groups.map((g) => (
              <GroupBlock key={g.id} folder={g} folders={folders} projects={projects.filter((p) => p.folderId === g.id)} order={order} onRename={setRenaming} onEdit={setDraft} />
            ))}
            {!isLoading && !error && here.length === 0 && inside.length === 0 && (
              <button type="button" onClick={start} className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border-secondary py-20 text-foreground-secondary hover:border-accent-brand hover:text-foreground-primary">
                <AudioLines size={30} strokeWidth={1.5} />
                <span className="text-sm font-medium">{folderId ? "Start a project in this folder" : "Start your first project"}</span>
              </button>
            )}
            {!isLoading && !error && here.length === 0 && inside.length === 0 && (
              <p className="-mt-4 text-center text-sm text-foreground-tertiary">
                Have a .runo or .bandlab file?{" "}
                <button type="button" onClick={pick} disabled={opening !== ""} className="font-medium text-accent-brand hover:underline">
                  Import it
                </button>
              </p>
            )}
            {here.length > 0 && (
              <section aria-label="Projects" className="pr-3 pl-4 max-md:pr-2 max-md:pl-1">
                <ProjectColumns />
                <ul className="flex flex-col">
                  {here.map((p) => (
                    <ProjectRow key={p.id} project={p} folders={folders} order={order} onRename={setRenaming} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
      <FolderDialog draft={draft} close={() => setDraft(null)} />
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
      {selecting && <SelectBar projects={listed} folders={folders} />}
    </div>
  );
}
