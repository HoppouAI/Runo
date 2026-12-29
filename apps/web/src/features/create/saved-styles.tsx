import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, Library, Music2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { SavedStyle } from "@runo/shared";
import { useUi } from "@/app/ui-store";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { useSees } from "@/features/auth/use-parts";
import { NoteStylesList } from "@/features/notes/note-styles";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useIsMobile } from "@/lib/use-mobile";
import { useSavedStyleMutations, useSavedStyles } from "./use-saved-styles";

type Props = { current: string; onPick: (body: string) => void };

export function SavedStylesButton({ current, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile();
  const pick = (body: string) => {
    onPick(body);
    setOpen(false);
  };
  const trigger = (
    <Button variant="tertiary" size="icon-sm" aria-label="View saved style prompts" onClick={mobile ? () => setOpen(true) : undefined}>
      <Library size={18} strokeWidth={1.75} />
    </Button>
  );

  if (mobile)
    return (
      <>
        {trigger}
        <DialogShell open={open} onOpenChange={setOpen} label="Styles" className="max-w-125 rounded-3xl p-6">
          <DialogClose className="absolute top-4 right-4" />
          <h2 className="pb-4 font-display text-2xl font-bold">Styles</h2>
          <StylePicker current={current} onPick={pick} onLeave={() => setOpen(false)} className="h-[min(60vh,32.5rem)]" />
        </DialogShell>
      </>
    );

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner side="right" align="end" sideOffset={8} collisionPadding={16} className="z-50 outline-none">
          <Popover.Popup
            aria-label="Styles"
            className="popup flex max-h-[min(32.5rem,70vh,var(--available-height))] w-90 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl bg-background-secondary/85 p-3 backdrop-blur-2xl backdrop-saturate-150"
          >
            <StylePicker current={current} onPick={pick} onLeave={() => setOpen(false)} className="flex-1" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function StylePicker({ current, onPick, onLeave, className }: Props & { onLeave: () => void; className?: string }) {
  const notes = useSees()("notes");
  const chosen = useUi((s) => s.stylesSource);
  const source = notes ? chosen : "saved";
  const setSource = useUi((s) => s.setStylesSource);
  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)}>
      {notes && (
        <SegmentedTabs
          ariaLabel="Where the styles come from"
          value={source}
          onChange={setSource}
          tabs={[
            { value: "saved", label: "Saved" },
            { value: "notes", label: "Notes" },
          ]}
          className="shrink-0"
        />
      )}
      {source === "notes" ? <NoteStylesList current={current} onPick={onPick} onLeave={onLeave} className="flex-1" /> : <SavedStylesList current={current} onPick={onPick} className="flex-1" />}
    </div>
  );
}

export function ViewIcon({ grid }: { grid: boolean }) {
  return grid ? (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <rect x="1" y="1" width="6" height="6" rx="1.5" />
      <rect x="9" y="1" width="6" height="6" rx="1.5" />
      <rect x="1" y="9" width="6" height="6" rx="1.5" />
      <rect x="9" y="9" width="6" height="6" rx="1.5" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <rect x="1" y="2.5" width="14" height="2" rx="1" />
      <rect x="1" y="7" width="14" height="2" rx="1" />
      <rect x="1" y="11.5" width="14" height="2" rx="1" />
    </svg>
  );
}

export function SavedStylesList({ current, onPick, className }: Props & { className?: string }) {
  const { data = [], isLoading } = useSavedStyles();
  const { create } = useSavedStyleMutations();
  const view = useUi((s) => s.stylesView);
  const setView = useUi((s) => s.setStylesView);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const q = query.trim().toLowerCase();
  const items = q ? data.filter((s) => s.name.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)) : data;
  const trimmed = current.trim();
  const alreadySaved = data.some((s) => s.body.trim() === trimmed);
  const grid = view === "grid";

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
            placeholder="Search styles"
            aria-label="Search styles"
            className="h-10 w-full rounded-full bg-background-tertiary pr-3 pl-10 text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary focus-visible:ring-2 focus-visible:ring-border-focus/40"
          />
        </label>
        <Button variant="standard" size="icon" aria-label="Save current styles" title="Save what is in the Styles box" disabled={!trimmed || alreadySaved || saving} onClick={() => setSaving(true)} className="shrink-0">
          <Plus size={16} strokeWidth={2} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className={cn("pb-2", grid ? "grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3" : "flex flex-col gap-0.5")}>
          {saving && <SaveRow body={trimmed} label="Name for the saved style" placeholder="Name this style" onSave={(name) => create.mutateAsync({ name, body: trimmed })} onDone={() => setSaving(false)} />}
          {items.map((s) => (grid ? <StyleCard key={s.id} style={s} active={s.body.trim() === trimmed} onPick={() => onPick(s.body)} /> : <StyleRow key={s.id} style={s} active={s.body.trim() === trimmed} onPick={() => onPick(s.body)} />))}
          {!isLoading && items.length === 0 && !saving && (
            <p className="col-span-full px-3 py-6 text-center text-xs text-foreground-tertiary">{q ? "No saved styles match that" : trimmed ? "Nothing saved yet. Press + to save what is in the Styles box." : "Nothing saved yet. Type a style prompt, then press + here to keep it."}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function SaveRow({ body, label, placeholder, onSave, onDone }: { body: string; label: string; placeholder: string; onSave: (name: string) => Promise<unknown>; onDone: () => void }) {
  const [name, setName] = useState(body.split(",")[0]?.trim().slice(0, 40) ?? "");
  const [busy, setBusy] = useState(false);
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    onSave(trimmed).then(
      () => {
        toast.success(`Saved "${trimmed}"`);
        onDone();
      },
      (err: Error) => {
        toast.error(err.message);
        setBusy(false);
      },
    );
  };
  return (
    <div className="col-span-full flex items-center gap-2 rounded-2xl bg-background-tertiary px-3 py-2.5">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 120))}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onDone();
        }}
        placeholder={placeholder}
        aria-label={label}
        className="h-8 min-w-0 flex-1 bg-transparent text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary"
      />
      <Button variant="tertiary" size="icon-xs" aria-label="Save" disabled={!name.trim() || busy} onClick={submit}>
        <Check size={14} strokeWidth={2} />
      </Button>
      <Button variant="tertiary" size="icon-xs" aria-label="Cancel saving" onClick={onDone}>
        <X size={14} strokeWidth={2} />
      </Button>
    </div>
  );
}

export function StyleIcon({ className }: { className?: string }) {
  return (
    <span className={cn("pointer-events-none relative flex shrink-0 items-center justify-center rounded-full border-[1.5px] border-current", className)}>
      <Music2 size={10} strokeWidth={2.5} />
    </span>
  );
}

function useRename(style: SavedStyle) {
  const { patch } = useSavedStyleMutations();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(style.name);
  const commit = () => {
    const trimmed = name.trim();
    setEditing(false);
    if (!trimmed || trimmed === style.name) return setName(style.name);
    patch.mutate({ id: style.id, name: trimmed }, { onError: (err) => toast.error(err.message) });
  };
  const field = editing ? (
    <input
      autoFocus
      value={name}
      onChange={(e) => setName(e.target.value.slice(0, 120))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") {
          setName(style.name);
          setEditing(false);
        }
      }}
      aria-label="Rename style"
      className="pointer-events-auto h-5 min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground-primary outline-none"
    />
  ) : (
    <>
      <span className="line-clamp-1 text-sm font-medium text-foreground-primary">{style.name}</span>
      <button type="button" aria-label={`Rename ${style.name}`} onClick={() => setEditing(true)} className="pointer-events-auto shrink-0 text-foreground-secondary opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground-primary focus-visible:opacity-100">
        <Pencil size={12} strokeWidth={2} />
      </button>
    </>
  );
  return { editing, field };
}

function DeleteStyle({ style, className }: { style: SavedStyle; className?: string }) {
  const { remove } = useSavedStyleMutations();
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <button type="button" aria-label={`Delete ${style.name}`} className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors", className)}>
            <Trash2 size={15} strokeWidth={1.75} />
          </button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="left" sideOffset={6} collisionPadding={8} className="z-50 outline-none">
          <Popover.Popup className="popup flex items-center gap-2 rounded-full bg-background-secondary py-1.5 pr-1.5 pl-3.5 text-xs text-foreground-primary">
            <span className="whitespace-nowrap">Are you sure?</span>
            <Popover.Close render={<Button variant="tertiary" size="xs" className="h-7">Cancel</Button>} />
            <Button
              variant="primary"
              size="xs"
              className="h-7"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(style.id, {
                  onSuccess: () => {
                    setOpen(false);
                    toast.info(`Deleted "${style.name}"`);
                  },
                  onError: (err) => toast.error(err.message),
                })
              }
            >
              Delete
            </Button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function StyleRow({ style, active, onPick }: { style: SavedStyle; active: boolean; onPick: () => void }) {
  const { editing, field } = useRename(style);
  return (
    <div className={cn("group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-background-tertiary", active && "bg-background-glass-thin")}>
      {!editing && <button type="button" aria-label={style.name} onClick={onPick} className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus/40" />}
      <StyleIcon className="size-5 text-foreground-secondary" />
      <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-1">{field}</div>
        <p className="line-clamp-2 text-xs whitespace-pre-line text-foreground-secondary">{style.body}</p>
        <span className="text-[0.6875rem] text-foreground-tertiary">{formatRelative(style.createdAt)}</span>
      </div>
      <DeleteStyle style={style} className="relative text-foreground-secondary hover:bg-background-glass-thick hover:text-foreground-primary" />
    </div>
  );
}

function StyleCard({ style, active, onPick }: { style: SavedStyle; active: boolean; onPick: () => void }) {
  const { editing, field } = useRename(style);
  return (
    <div className="group relative">
      <div className={cn("relative flex aspect-square w-full flex-col gap-1.5 overflow-hidden rounded-2xl border bg-background-secondary p-3 transition-colors hover:bg-background-tertiary", active ? "border-foreground-tertiary" : "border-border-primary")}>
        {!editing && <button type="button" aria-label={style.name} onClick={onPick} className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus/40" />}
        <div className="pointer-events-none relative flex min-w-0 items-center gap-1.5 pr-6">
          <StyleIcon className="size-4 text-foreground-primary" />
          {field}
        </div>
        <p className="pointer-events-none relative min-h-0 flex-1 overflow-hidden text-xs whitespace-pre-line text-foreground-secondary [mask-image:linear-gradient(to_bottom,black_80%,transparent)]">{style.body}</p>
      </div>
      <DeleteStyle style={style} className="absolute top-1.5 right-1.5 bg-background-primary/60 text-foreground-primary opacity-70 backdrop-blur-sm hover:opacity-100" />
    </div>
  );
}
