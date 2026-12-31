import { useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ChevronDown, Folder, MoreHorizontal } from "lucide-react";
import type { StudioFolder, StudioProjectSummary } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { Faces } from "../people/faces";
import { LeaveDialog } from "../people/leave-dialog";
import { saveProjectFile } from "../project-file/save";
import { useProjectActions } from "../use-project";
import { dragItem, moveItems, useDropOn, useMove } from "./move";
import type { FolderDraft } from "./folder-dialog";
import { usePicked, useSelecting } from "./selecting";
import { useLibraryActions } from "./use-folders";

export const when = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
export const projectCount = (n: number) => `${n} project${n === 1 ? "" : "s"}`;

export function More({ label, items }: { label: string; items: MenuItemSpec[] }) {
  return (
    <Menu
      trigger={
        <Button variant="ghost" size="icon-xs" aria-label={`Options for ${label}`}>
          <MoreHorizontal size={18} />
        </Button>
      }
      items={items}
    />
  );
}

const columns = { people: "w-28 max-md:hidden", tracks: "w-24 max-lg:hidden", tempo: "w-24 max-lg:hidden", changed: "w-28 text-right max-md:hidden" };

export function ProjectColumns() {
  return (
    <div className="flex items-center gap-4 border-b border-border-primary pr-12 pb-2 text-xs text-foreground-tertiary max-md:hidden">
      <span className="flex-1">Name</span>
      <span className={columns.people}>People</span>
      <span className={columns.tracks}>Tracks</span>
      <span className={columns.tempo}>Tempo</span>
      <span className={columns.changed}>Changed</span>
    </div>
  );
}

type ProjectProps = { project: StudioProjectSummary; folders: StudioFolder[]; order: string[]; onRename: (p: StudioProjectSummary) => void };

export function ProjectRow({ project: p, folders, order, onRename }: ProjectProps) {
  const navigate = useNavigate();
  const { duplicate, remove } = useProjectActions();
  const { leave } = useLibraryActions();
  const move = useMove();
  const selecting = useSelecting((s) => s.on);
  const picked = usePicked((s) => s.ids.includes(p.id));
  const { toggle, rangeTo } = usePicked.getState();
  const pick = (e: MouseEvent) => (e.shiftKey ? rangeTo(p.id, order) : toggle(p.id));
  const [leaving, setLeaving] = useState(false);
  const goOut = () => leave.mutate(p.id, { onError: say });
  const tracks = `${p.tracks} track${p.tracks === 1 ? "" : "s"}`;
  const open = () => void navigate(`/studio/${p.id}`);
  return (
    <li {...(selecting ? {} : dragItem({ kind: "project", id: p.id }))} className={cn("group flex items-center gap-4 border-b border-border-primary max-md:gap-1", selecting && "select-none", picked && "bg-background-glass-thin")}>
      {selecting && <input type="checkbox" checked={picked} onClick={pick} onChange={() => undefined} aria-label={`Select ${p.title}`} className="ml-2 size-4 shrink-0 cursor-pointer accent-accent-brand max-md:mr-2" />}
      <Link
        to={`/studio/${p.id}`}
        draggable={false}
        onClick={(e) => {
          if (!selecting) return;
          e.preventDefault();
          pick(e);
        }}
        className="flex min-w-0 flex-1 items-center gap-4 py-4 max-md:gap-3 max-md:py-3"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-2.5">
            <span className="truncate text-base font-medium group-hover:text-accent-brand">{p.title}</span>
            {p.owner && (
              <span className="shrink-0 text-xs text-foreground-tertiary max-md:hidden">
                by {p.owner.name}
                {!p.rights.edit && ", listen only"}
              </span>
            )}
          </span>
          <span className="truncate text-xs text-foreground-tertiary md:hidden">{[p.owner && `by ${p.owner.name}`, p.owner && !p.rights.edit && "listen only", tracks, when(p.updatedAt)].filter(Boolean).join(", ")}</span>
        </span>
        {p.people.length > 0 && (
          <span className="md:hidden">
            <Faces people={p.people} most={2} />
          </span>
        )}
        <span className={columns.people}>{p.people.length > 0 && <Faces people={p.people} most={3} />}</span>
        <span className={cn("text-sm text-foreground-tertiary", columns.tracks)}>{tracks}</span>
        <span className={cn("font-mono text-xs text-foreground-tertiary", columns.tempo)}>{Math.round(p.bpm * 100) / 100} bpm</span>
        <span className={cn("text-sm text-foreground-tertiary", columns.changed)}>{when(p.updatedAt)}</span>
      </Link>
      <More
        label={p.title}
        items={[
          { label: "Open", onClick: open },
          { label: "Rename", disabled: !p.rights.edit, onClick: () => onRename(p) },
          { label: "Duplicate", disabled: !p.rights.copy, onClick: () => duplicate.mutate(p.id, { onError: say }) },
          { label: "Download project file", disabled: !p.rights.export || !p.rights.copy, onClick: () => void saveProjectFile(p.id) },
          moveItems(folders, { kind: "project", id: p.id }, p.folderId, move),
          { type: "separator" },
          ...(p.owner || p.people.length > 0 ? [{ label: "Leave project", danger: true, onClick: () => (p.owner ? goOut() : setLeaving(true)) }] : []),
          ...(p.owner ? [] : [{ label: "Move to trash", danger: true, onClick: () => remove.mutate(p.id, { onError: say }) }]),
        ]}
      />
      <LeaveDialog id={p.id} title={p.title} open={leaving} close={() => setLeaving(false)} onLeave={goOut} />
    </li>
  );
}

type FolderProps = { folder: StudioFolder; folders: StudioFolder[]; onEdit: (draft: FolderDraft) => void };

function useFolderMenu({ folder, folders, onEdit }: FolderProps): MenuItemSpec[] {
  const { removeFolder } = useLibraryActions();
  const move = useMove();
  return [
    { label: folder.kind === "group" ? "Rename" : "Name and color", onClick: () => onEdit({ kind: folder.kind, parentId: folder.parentId, folder }) },
    moveItems(folders, { kind: "folder", id: folder.id }, folder.parentId, move),
    { type: "separator" },
    { label: folder.kind === "group" ? "Ungroup" : "Remove folder, keep projects", danger: true, onClick: () => removeFolder.mutate(folder.id, { onError: say }) },
  ];
}

export function FolderCard({ count, to, ...props }: FolderProps & { count: number; to: string }) {
  const { folder } = props;
  const drop = useDropOn(folder.id);
  const items = useFolderMenu(props);
  return (
    <li {...dragItem({ kind: "folder", id: folder.id })} {...drop.props} className={cn("group flex items-center gap-1 rounded-xl bg-background-glass-thin pr-2 hover:bg-background-glass-thick", drop.over && "ring-2 ring-accent-brand")}>
      <Link to={to} draggable={false} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4">
        <Folder size={20} strokeWidth={1.75} className="shrink-0" style={{ color: folder.color, fill: `color-mix(in srgb, ${folder.color} 30%, transparent)` }} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{folder.name}</span>
          <span className="text-xs text-foreground-tertiary">{projectCount(count)}</span>
        </span>
      </Link>
      <More label={folder.name} items={items} />
    </li>
  );
}

export function GroupBlock({ projects, order, onRename, ...props }: FolderProps & { projects: StudioProjectSummary[] } & Pick<ProjectProps, "order" | "onRename">) {
  const { folder, folders } = props;
  const [folded, setFolded] = useState(false);
  const shut = useSelecting((s) => !s.on) && folded;
  const drop = useDropOn(folder.id);
  const items = useFolderMenu(props);
  return (
    <section {...drop.props} aria-label={folder.name} className={cn("rounded-xl bg-background-glass-thin pr-3 pl-4 max-md:pr-2", drop.over && "ring-2 ring-accent-brand")}>
      <div {...dragItem({ kind: "folder", id: folder.id })} className="flex items-center gap-3">
        <button type="button" aria-expanded={!shut} onClick={() => setFolded(!shut)} className="flex min-w-0 flex-1 items-center gap-2.5 py-3 text-left">
          <ChevronDown size={16} className={cn("shrink-0 text-foreground-tertiary transition-transform", shut && "-rotate-90")} />
          <span className="truncate text-sm font-semibold">{folder.name}</span>
          <span className="shrink-0 text-xs text-foreground-tertiary">{projectCount(projects.length)}</span>
        </button>
        <More label={folder.name} items={items} />
      </div>
      {!shut && projects.length === 0 && <p className="pb-4 pl-6.5 text-sm max-md:pl-0 text-foreground-tertiary">Drag projects here, or use Move to in their menu.</p>}
      {!shut && projects.length > 0 && (
        <ul className="flex flex-col pl-6.5 max-md:pl-0 [&>li:last-child]:border-b-0">
          {projects.map((p) => (
            <ProjectRow key={p.id} project={p} folders={folders} order={order} onRename={onRename} />
          ))}
        </ul>
      )}
    </section>
  );
}
