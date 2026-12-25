import { useState } from "react";
import { Plus, Search, SquareArrowOutUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useUi } from "@/app/ui-store";
import { SaveRow, StyleIcon, ViewIcon } from "@/features/create/saved-styles";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { navigate } from "@/lib/navigate";
import { kinds, noteFrom, noteTitle } from "./note-text";
import { createNote, useNotes } from "./use-notes";

type Props = { current: string; onPick: (body: string) => void; onLeave: () => void; className?: string };

type Entry = { key: string; noteId: string; name: string; body: string; updatedAt: string };

export function NoteStylesList({ current, onPick, onLeave, className }: Props) {
  const { data: notes = [], isLoading, error } = useNotes();
  const view = useUi((s) => s.stylesView);
  const setView = useUi((s) => s.setStylesView);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const grid = view === "grid";
  const trimmed = current.trim();
  const q = query.trim().toLowerCase();

  const entries: Entry[] = notes.flatMap((n) =>
    n.blocks
      .filter((b) => b.kind === "style" && b.text.trim())
      .map((b) => ({ key: `${n.id}:${b.id}`, noteId: n.id, name: [noteTitle(n), b.label.trim()].filter(Boolean).join(", "), body: b.text.trim(), updatedAt: n.updatedAt })),
  );
  const items = q ? entries.filter((e) => e.name.toLowerCase().includes(q) || e.body.toLowerCase().includes(q)) : entries;
  const kept = entries.some((e) => e.body === trimmed);

  const pick = (body: string) => {
    const max = kinds.style.max!;
    if (body.length > max) toast.warning("That style did not fit in the box, so the end was left out");
    onPick(body.slice(0, max));
  };
  const openNote = (id: string) => {
    onLeave();
    void navigate(`/notes/${id}`);
  };

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex shrink-0 items-center gap-2 pb-3">
        <Button variant="standard" size="icon" aria-label={grid ? "List view" : "Grid view"} onClick={() => setView(grid ? "list" : "grid")} className="shrink-0">
          <ViewIcon grid={!grid} />
        </Button>
        <label className="relative flex h-10 min-w-0 flex-1 items-center">
          <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute left-3.5 text-foreground-tertiary" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search styles in notes"
            aria-label="Search styles in notes"
            className="h-10 w-full rounded-full bg-background-tertiary pr-3 pl-10 text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/40"
          />
        </label>
        <Button variant="standard" size="icon" aria-label="Save current styles as a note" title={kept ? "Already in your notes" : "Save what is in the Styles box as a note"} disabled={!trimmed || kept || saving || isLoading} onClick={() => setSaving(true)} className="shrink-0">
          <Plus size={16} strokeWidth={2} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className={cn("pb-2", grid ? "grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3" : "flex flex-col gap-0.5")}>
          {saving && <SaveRow body={trimmed} label="Name for the note" placeholder="Name this note" onSave={(name) => createNote(noteFrom({ title: name, lyrics: "", style: trimmed }))} onDone={() => setSaving(false)} />}
          {items.map((e) => (
            <NoteStyle key={e.key} entry={e} grid={grid} active={e.body === trimmed} onPick={() => pick(e.body)} onOpen={() => openNote(e.noteId)} />
          ))}
          {!isLoading && !items.length && !saving && (
            <p className={cn("col-span-full px-3 py-6 text-center text-xs", error ? "text-accent-error" : "text-foreground-tertiary")}>
              {error ? "Your notes could not be loaded" : q ? "No styles in your notes match that" : "Style prompts you put in Notes show up here"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function NoteStyle({ entry, grid, active, onPick, onOpen }: { entry: Entry; grid: boolean; active: boolean; onPick: () => void; onOpen: () => void }) {
  const pick = <button type="button" aria-label={entry.name} onClick={onPick} className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus/40" />;
  const open = (className: string) => (
    <button type="button" aria-label={`Open the note ${entry.name}`} title="Open the note" onClick={onOpen} className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors", className)}>
      <SquareArrowOutUpRight size={15} strokeWidth={1.75} />
    </button>
  );
  if (grid)
    return (
      <div className={cn("relative flex aspect-square w-full flex-col gap-1.5 overflow-hidden rounded-2xl border bg-background-secondary p-3 transition-colors hover:bg-background-tertiary", active ? "border-foreground-tertiary" : "border-border-primary")}>
        {pick}
        <div className="pointer-events-none relative flex min-w-0 items-center gap-1.5 pr-6">
          <StyleIcon className="size-4 text-foreground-primary" />
          <span className="line-clamp-1 text-sm font-medium text-foreground-primary">{entry.name}</span>
        </div>
        <p className="pointer-events-none relative min-h-0 flex-1 overflow-hidden text-xs whitespace-pre-line text-foreground-secondary [mask-image:linear-gradient(to_bottom,black_80%,transparent)]">{entry.body}</p>
        {open("absolute top-1.5 right-1.5 bg-background-primary/60 text-foreground-primary opacity-70 backdrop-blur-sm hover:opacity-100")}
      </div>
    );
  return (
    <div className={cn("relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-background-tertiary", active && "bg-background-glass-thin")}>
      {pick}
      <StyleIcon className="size-5 text-foreground-secondary" />
      <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-1 text-sm font-medium text-foreground-primary">{entry.name}</span>
        <p className="line-clamp-2 text-xs whitespace-pre-line text-foreground-secondary">{entry.body}</p>
        <span className="text-[0.6875rem] text-foreground-tertiary">{formatRelative(entry.updatedAt)}</span>
      </div>
      {open("relative text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary")}
    </div>
  );
}
