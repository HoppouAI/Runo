import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { NotebookPen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { typedTitle } from "@/features/create/create-store";
import { useForm, useFormStore } from "@/features/create/form-scope";
import { cn } from "@/lib/cn";
import { navigate } from "@/lib/navigate";
import { useIsMobile } from "@/lib/use-mobile";
import { firstOf, hasKind, kinds, noteFrom, notePreview, noteTitle } from "./note-text";
import { fillCreate } from "./use-in-create";
import { createNote, useNotes } from "./use-notes";

export function NotesButton() {
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile();
  const trigger = (
    <Button variant="tertiary" size="icon-sm" aria-label="Notes" title="Save to Notes or pick from them" onClick={mobile ? () => setOpen(true) : undefined}>
      <NotebookPen size={18} strokeWidth={1.75} />
    </Button>
  );
  if (mobile)
    return (
      <>
        {trigger}
        <DialogShell open={open} onOpenChange={setOpen} label="Notes" className="max-w-125 rounded-3xl p-6">
          <DialogClose className="absolute top-4 right-4" />
          <h2 className="pb-4 font-display text-2xl font-bold">Notes</h2>
          <PickNote onDone={() => setOpen(false)} className="h-[min(60vh,30rem)]" />
        </DialogShell>
      </>
    );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner side="right" align="start" sideOffset={8} collisionPadding={16} className="z-50 outline-none">
          <Popover.Popup aria-label="Notes" className="popup flex max-h-[min(30rem,70vh,var(--available-height))] w-84 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl bg-background-secondary/90 p-3 backdrop-blur-2xl">
            <PickNote onDone={() => setOpen(false)} className="min-h-0 flex-1" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PickNote({ onDone, className }: { onDone: () => void; className?: string }) {
  const { data: notes = [], isLoading, error } = useNotes();
  const form = useFormStore();
  const lyrics = useForm((s) => s.lyrics);
  const styles = useForm((s) => s.styles);
  const [saving, setSaving] = useState(false);
  const usable = notes.filter((n) => hasKind(n, "lyrics") || hasKind(n, "style"));
  const words = lyrics.trim();
  const style = styles.trim();
  const kept = usable.some((n) => (!words || n.blocks.some((b) => b.text.trim() === words)) && (!style || n.blocks.some((b) => b.text.trim() === style)));
  const what = words && style ? "lyrics and styles" : style ? "styles" : "lyrics";

  const save = () => {
    const s = form.getState();
    setSaving(true);
    createNote(noteFrom({ title: typedTitle(s) || s.title || s.audio?.title || "", lyrics, style: styles }))
      .then(
        (note) => {
          toast.success(`Saved "${noteTitle(note)}" to Notes`);
          onDone();
        },
        (err: Error) => toast.error(err.message),
      )
      .finally(() => setSaving(false));
  };

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <button
        type="button"
        disabled={(!words && !style) || kept || saving}
        onClick={save}
        className="flex h-11 shrink-0 items-center gap-3 rounded-xl bg-background-glass-thin px-3 text-left text-sm font-medium text-foreground-primary transition-colors hover:bg-background-glass-thick disabled:text-foreground-tertiary disabled:hover:bg-background-glass-thin"
      >
        <Plus size={16} strokeWidth={2} className="shrink-0" />
        {!words && !style ? "Write something first to save it" : kept ? "Already in your notes" : `Save these ${what} as a note`}
      </button>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {usable.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => {
                onDone();
                fillCreate({ title: n.title.trim(), lyrics: firstOf(n, "lyrics"), style: firstOf(n, "style") }, form);
              }}
              className="flex w-full flex-col gap-0.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-background-glass-thin"
            >
              <span className="flex w-full items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground-primary">{noteTitle(n)}</span>
                {(["lyrics", "style"] as const).map((kind) => {
                  const Icon = kinds[kind].icon;
                  return hasKind(n, kind) && <Icon key={kind} size={12} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" aria-label={`Has ${kinds[kind].name.toLowerCase()}`} />;
                })}
              </span>
              <span className="line-clamp-1 text-xs text-foreground-tertiary">{notePreview(n)}</span>
            </button>
          </li>
        ))}
        {!usable.length && !isLoading && <li className={cn("px-3 py-6 text-center text-xs", error ? "text-accent-error" : "text-foreground-tertiary")}>{error ? "Your notes could not be loaded" : "Notes with lyrics or a style prompt show up here"}</li>}
      </ul>
      <Button
        variant="tertiary"
        size="sm"
        className="shrink-0 self-start text-foreground-secondary"
        onClick={() => {
          onDone();
          void navigate("/notes");
        }}
      >
        Open Notes
      </Button>
    </div>
  );
}
