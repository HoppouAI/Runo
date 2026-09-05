import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, Library, Music2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { SavedStyle } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useSavedStyleMutations, useSavedStyles } from "./use-saved-styles";

type Props = { current: string; onPick: (body: string) => void };

export function SavedStylesButton({ current, onPick }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button variant="tertiary" size="icon-sm" aria-label="View saved style prompts">
            <Library size={18} strokeWidth={1.75} />
          </Button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50 outline-none">
          <Popover.Popup aria-label="Saved style prompts" className="popup flex max-h-(--available-height) w-90 flex-col overflow-hidden rounded-2xl bg-background-secondary/90 backdrop-blur-lg">
            <SavedStylesList
              current={current}
              onPick={(body) => {
                onPick(body);
                setOpen(false);
              }}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function SavedStylesList({ current, onPick, className }: Props & { className?: string }) {
  const { data = [], isLoading } = useSavedStyles();
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const q = query.trim().toLowerCase();
  const items = q ? data.filter((s) => s.name.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)) : data;
  const trimmed = current.trim();
  const alreadySaved = data.some((s) => s.body.trim() === trimmed);

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-center gap-2 p-3">
        <Button variant="standard" size="icon" aria-label="Save current styles" disabled={!trimmed || alreadySaved || saving} onClick={() => setSaving(true)} className="shrink-0">
          <Plus size={16} strokeWidth={2} />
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
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1.5 pb-2">
        {saving && <SaveRow body={trimmed} onDone={() => setSaving(false)} />}
        {items.map((s) => (
          <StyleRow key={s.id} style={s} active={s.body.trim() === trimmed} onPick={() => onPick(s.body)} />
        ))}
        {!isLoading && items.length === 0 && !saving && (
          <p className="px-3 py-6 text-center text-xs text-foreground-tertiary">{q ? "No saved styles match that" : trimmed ? "Nothing saved yet. Press + to save what is in the Styles box." : "Nothing saved yet. Type a style prompt, then press + here to keep it."}</p>
        )}
      </div>
    </div>
  );
}

function SaveRow({ body, onDone }: { body: string; onDone: () => void }) {
  const { create } = useSavedStyleMutations();
  const [name, setName] = useState(body.split(",")[0]?.trim().slice(0, 40) ?? "");
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(
      { name: trimmed, body },
      {
        onSuccess: () => {
          toast.success(`Saved "${trimmed}"`);
          onDone();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-background-tertiary px-3 py-2.5">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 120))}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onDone();
        }}
        placeholder="Name this style"
        aria-label="Name for the saved style"
        className="h-8 min-w-0 flex-1 bg-transparent text-sm text-foreground-primary outline-none placeholder:text-foreground-tertiary"
      />
      <Button variant="tertiary" size="icon-xs" aria-label="Save" disabled={!name.trim() || create.isPending} onClick={submit}>
        <Check size={14} strokeWidth={2} />
      </Button>
      <Button variant="tertiary" size="icon-xs" aria-label="Cancel saving" onClick={onDone}>
        <X size={14} strokeWidth={2} />
      </Button>
    </div>
  );
}

function StyleRow({ style, active, onPick }: { style: SavedStyle; active: boolean; onPick: () => void }) {
  const { patch, remove } = useSavedStyleMutations();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(style.name);
  const commit = () => {
    const trimmed = name.trim();
    setEditing(false);
    if (!trimmed || trimmed === style.name) return setName(style.name);
    patch.mutate({ id: style.id, name: trimmed }, { onError: (err) => toast.error(err.message) });
  };
  return (
    <div className={cn("group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-background-tertiary", active && "bg-background-glass-thin")}>
      {!editing && <button type="button" aria-label={style.name} onClick={onPick} className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus/40" />}
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background-glass-thick text-foreground-secondary">
        <Music2 size={14} strokeWidth={1.75} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1">
          {editing ? (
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
              className="h-5 min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground-primary outline-none"
            />
          ) : (
            <span className="line-clamp-1 text-sm font-medium text-foreground-primary">{style.name}</span>
          )}
          {!editing && (
            <button type="button" aria-label={`Rename ${style.name}`} onClick={() => setEditing(true)} className="relative z-10 shrink-0 text-foreground-tertiary opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground-primary">
              <Pencil size={12} strokeWidth={2} />
            </button>
          )}
        </div>
        <p className="line-clamp-2 text-xs whitespace-pre-line text-foreground-secondary">{style.body}</p>
        <span className="text-[0.6875rem] text-foreground-tertiary">{formatRelative(style.createdAt)}</span>
      </div>
      <button
        type="button"
        aria-label={`Delete ${style.name}`}
        onClick={() => remove.mutate(style.id, { onSuccess: () => toast.info(`Deleted "${style.name}"`), onError: (err) => toast.error(err.message) })}
        className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-foreground-tertiary opacity-0 transition-opacity group-hover:opacity-100 hover:bg-background-glass-thick hover:text-accent-error"
      >
        <Trash2 size={14} strokeWidth={1.75} />
      </button>
    </div>
  );
}
