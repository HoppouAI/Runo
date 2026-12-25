import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Loader2, Pin, Search, SquarePen, X } from "lucide-react";
import type { Note, NoteKind } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useElementWidth } from "@/lib/use-mobile";
import { usePageTitle } from "@/lib/use-page-title";
import { NoteEditor } from "./note-editor";
import { hasKind, kinds, matches, notePreview, noteTitle } from "./note-text";
import { createNote, newBlock, useNotes } from "./use-notes";

const twoPanes = 760;

type Filter = "all" | "lyrics" | "style";

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "lyrics", label: "Lyrics" },
  { value: "style", label: "Styles" },
];

export function NotesPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const room = useElementWidth(box);
  const { data: notes, error, refetch } = useNotes();
  const [busy, setBusy] = useState(false);
  const wide = room >= twoPanes;
  const note = notes?.find((n) => n.id === id);
  const newest = notes?.[0]?.id;
  usePageTitle(note ? `${noteTitle(note)} | Notes` : "Notes");

  useEffect(() => {
    if (!notes || !room || note) return;
    if (wide && newest) void navigate(`/notes/${newest}`, { replace: true });
    else if (id) void navigate("/notes", { replace: true });
  }, [notes, note, id, newest, wide, room, navigate]);

  const start = (kind: NoteKind = "text") => {
    if (busy) return;
    setBusy(true);
    createNote({ blocks: [newBlock(kind)] }, true)
      .then((made) => navigate(`/notes/${made.id}`), (err: Error) => toast.error(err.message))
      .finally(() => setBusy(false));
  };

  const body = () => {
    if (error && !notes)
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-sm text-accent-error">Your notes could not be loaded. {error.message}</p>
          <Button variant="standard" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      );
    if (!notes || !room)
      return (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 size={20} strokeWidth={2} className="animate-spin text-foreground-tertiary" aria-label="Loading notes" />
        </div>
      );
    if (!notes.length) return <FirstNote busy={busy} onStart={start} />;
    if (wide)
      return (
        <div className="grid min-h-0 flex-1 grid-cols-[19rem_minmax(0,1fr)]">
          <NoteList notes={notes} openId={note?.id} busy={busy} onNew={() => start()} className="border-r border-border-primary" />
          <div className="flex min-h-0 min-w-0 flex-col">{note && <NoteEditor key={note.id} note={note} />}</div>
        </div>
      );
    if (note) return <NoteEditor key={note.id} note={note} onBack={() => void navigate("/notes")} />;
    return <NoteList notes={notes} busy={busy} onNew={() => start()} className="flex-1" />;
  };

  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col">
      {body()}
    </div>
  );
}

function FirstNote({ busy, onStart }: { busy: boolean; onStart: (kind: NoteKind) => void }) {
  const starts: { kind: NoteKind; title: string; body: string }[] = [
    { kind: "lyrics", title: "Lyrics", body: "Verses, hooks and lines you don't want to lose" },
    { kind: "style", title: "Style prompt", body: "A sound that worked, ready to use again" },
    { kind: "text", title: "Blank note", body: "Ideas, plans, anything else" },
  ];
  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 py-8 max-md:px-4">
      <div className="mx-auto flex w-full max-w-190 flex-1 flex-col justify-center gap-8">
        <div>
          <h1 className="font-display text-4xl font-bold">Notes</h1>
          <p className="mt-2 max-w-120 text-sm text-foreground-tertiary">Keep lyrics, style prompts and song ideas together, then send them to Create when they are ready.</p>
        </div>
        <ul className="flex flex-col border-t border-border-primary">
          {starts.map(({ kind, title, body }) => {
            const Icon = kinds[kind].icon;
            return (
              <li key={kind} className="border-b border-border-primary">
                <button type="button" disabled={busy} onClick={() => onStart(kind)} className="group flex w-full items-center gap-4 px-1 py-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60 disabled:opacity-60">
                  <Icon size={20} strokeWidth={1.75} className="shrink-0 text-accent-brand" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-base font-medium text-foreground-primary group-hover:text-accent-brand">{title}</span>
                    <span className="text-sm text-foreground-tertiary">{body}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function NoteList({ notes, openId, busy, onNew, className }: { notes: Note[]; openId?: string; busy: boolean; onNew: () => void; className?: string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const shown = notes.filter((n) => (filter === "all" || hasKind(n, filter)) && matches(n, query));
  return (
    <div className={cn("flex min-h-0 min-w-0 flex-col", className)}>
      <div className="flex h-17 shrink-0 items-center justify-between pr-4 pl-6">
        <h1 className="font-display text-2xl font-bold">Notes</h1>
        <Button variant="standard" size="icon-sm" aria-label="New note" title="New note" disabled={busy} onClick={onNew}>
          <SquarePen size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <div className="flex shrink-0 flex-col gap-3 px-4 pb-3">
        <label className="relative flex h-10 items-center">
          <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute left-3.5 text-foreground-tertiary" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search notes"
            aria-label="Search notes"
            className="h-10 w-full rounded-full bg-background-glass-thin pr-10 pl-10 text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/40"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 flex size-7 items-center justify-center rounded-full text-foreground-tertiary hover:text-foreground-primary">
              <X size={14} strokeWidth={2} />
            </button>
          )}
        </label>
        <div role="radiogroup" aria-label="Show notes with" className="flex gap-1">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn("rounded-full px-3 py-1.5 text-xs font-medium transition-colors", filter === f.value ? "bg-background-glass-thick text-foreground-primary" : "text-foreground-tertiary hover:text-foreground-primary")}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-2 pb-6">
        {shown.map((n) => (
          <NoteRow key={n.id} note={n} open={n.id === openId} />
        ))}
        {shown.length === 0 && <li className="px-4 py-8 text-center text-sm text-foreground-tertiary">{query.trim() ? "No notes match that" : filter === "lyrics" ? "No notes with lyrics yet" : "No notes with a style prompt yet"}</li>}
      </ul>
    </div>
  );
}

function NoteRow({ note, open }: { note: Note; open: boolean }) {
  const navigate = useNavigate();
  const preview = notePreview(note);
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <li>
      <button
        ref={row}
        type="button"
        aria-current={open || undefined}
        onClick={() => void navigate(`/notes/${note.id}`)}
        className={cn("flex w-full flex-col gap-1 rounded-xl px-4 py-3 text-left transition-colors outline-none hover:bg-background-glass-thin focus-visible:ring-2 focus-visible:ring-border-focus/40", open && "bg-background-glass-thick hover:bg-background-glass-thick")}
      >
        <span className="flex w-full items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground-primary">{noteTitle(note)}</span>
          {note.pinned && <Pin size={12} strokeWidth={2} className="shrink-0 fill-current text-accent-brand" aria-label="Pinned" />}
        </span>
        <span className="line-clamp-2 text-xs leading-4.5 text-foreground-tertiary">{preview || "Nothing else in here yet"}</span>
        <span className="flex items-center gap-2 text-[11px] text-foreground-tertiary">
          {formatRelative(note.updatedAt)}
          {(["lyrics", "style"] as const).map((kind) => {
            const Icon = kinds[kind].icon;
            return hasKind(note, kind) && <Icon key={kind} size={12} strokeWidth={1.75} aria-label={`Has ${kinds[kind].name.toLowerCase()}`} />;
          })}
        </span>
      </button>
    </li>
  );
}
