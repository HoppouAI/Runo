import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, CopyPlus, Download, MoreHorizontal, Pin, PinOff, Sparkles, Trash2 } from "lucide-react";
import { noteLimits, type Note, type NoteBlock, type NoteKind } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Menu } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { copyText } from "@/features/share/share-dialog";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { navigate } from "@/lib/navigate";
import { GrowArea } from "./grow-area";
import { NoteBlockView } from "./note-block";
import { firstOf, kinds, noteAsText, noteTitle } from "./note-text";
import { useSees } from "@/features/auth/use-parts";
import { fillCreate } from "./use-in-create";
import { blockId, createNote, editNote, isFresh, isPending, newBlock, openNote, pinNote, removeNote, useSaveState } from "./use-notes";

type Draft = Pick<Note, "title" | "blocks">;

const same = (a: Draft, b: Draft) => a.title === b.title && JSON.stringify(a.blocks) === JSON.stringify(b.blocks);

function saveText(file: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${file.replace(/[\\/:*?"<>|]/g, " ").trim() || "Note"}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NoteEditor({ note, onBack }: { note: Note; onBack?: () => void }) {
  const [draft, setDraft] = useState<Draft>({ title: note.title, blocks: note.blocks });
  const canCreate = useSees()("create");
  const [focusId, setFocusId] = useState("");
  const [removing, setRemoving] = useState(false);
  const title = useRef<HTMLTextAreaElement>(null);
  const saving = useSaveState(note.id);
  const { id } = note;

  useEffect(() => openNote(id), [id]);
  useEffect(() => {
    if (isFresh(id)) title.current?.focus();
  }, [id]);
  useEffect(() => {
    if (!isPending(id)) setDraft((d) => (same(d, note) ? d : { title: note.title, blocks: note.blocks }));
  }, [id, note]);

  const change = (part: Partial<Draft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    editNote(id, next);
  };

  const { blocks } = draft;
  const edit = (blockId: string, part: Partial<NoteBlock>) => change({ blocks: blocks.map((b) => (b.id === blockId ? { ...b, ...part } : b)) });
  const move = (from: number, by: -1 | 1) => {
    const next = [...blocks];
    const [picked] = next.splice(from, 1);
    if (picked) next.splice(from + by, 0, picked);
    change({ blocks: next });
  };
  const add = (kind: NoteKind) => {
    const block = newBlock(kind);
    const only = blocks.length === 1 && blocks[0]!.kind === "text" && !blocks[0]!.text.trim();
    setFocusId(block.id);
    change({ blocks: only ? [block] : [...blocks, block] });
  };
  const enter = () => {
    if (blocks[0]) document.querySelector<HTMLTextAreaElement>(`[data-block="${blocks[0].id}"] textarea`)?.focus();
    else add("text");
  };

  const now = { ...note, ...draft };
  const lyrics = firstOf(now, "lyrics");
  const style = firstOf(now, "style");
  const empty = !noteAsText(now);
  const duplicate = () =>
    void createNote({ title: `${noteTitle(now).slice(0, noteLimits.title - 5)} copy`, blocks: blocks.map((b) => ({ ...b, id: blockId() })) }).then(
      (copy) => navigate(`/notes/${copy.id}`),
      (err: Error) => toast.error(err.message),
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-17 shrink-0 items-center gap-1 px-4">
        {onBack && (
          <Button variant="tertiary" size="icon-sm" aria-label="Back to all notes" onClick={onBack}>
            <ArrowLeft size={18} strokeWidth={1.75} />
          </Button>
        )}
        <span role="status" className={cn("min-w-0 flex-1 truncate px-2 text-xs text-foreground-tertiary", saving === "error" && "text-accent-error")}>
          {saving === "error" ? "Not saved, trying again" : saving === "saving" ? "Saving" : `Edited ${formatRelative(note.updatedAt)}`}
        </span>
        <Button variant="tertiary" size="icon-sm" className="max-sm:hidden" aria-label={note.pinned ? "Unpin note" : "Pin note"} aria-pressed={note.pinned} title={note.pinned ? "Unpin" : "Pin to the top"} onClick={() => void pinNote(note)}>
          <Pin size={16} strokeWidth={1.75} className={cn(note.pinned && "fill-current text-accent-brand")} />
        </Button>
        <Menu
          items={[
            { label: "Copy Everything", icon: <Copy />, disabled: empty, onClick: () => void copyText(noteAsText(now)).then(() => toast.success("Note copied"), (err: Error) => toast.error(err.message)) },
            { label: "Download as Text", icon: <Download />, disabled: empty, onClick: () => saveText(noteTitle(now), noteAsText(now)) },
            { label: "Duplicate", icon: <CopyPlus />, disabled: empty, onClick: duplicate },
            { label: note.pinned ? "Unpin" : "Pin", icon: note.pinned ? <PinOff /> : <Pin />, onClick: () => void pinNote(note) },
            { type: "separator" },
            { label: "Delete Note", icon: <Trash2 />, danger: true, onClick: () => (empty ? void removeNote(id) : setRemoving(true)) },
          ]}
          trigger={
            <Button variant="tertiary" size="icon-sm" aria-label="Note options">
              <MoreHorizontal size={18} strokeWidth={1.75} />
            </Button>
          }
        />
        {canCreate && (
          <Button variant="primary" size="sm" className="ml-2 px-4" disabled={!lyrics && !style} title={lyrics || style ? "Puts this note's lyrics and style into Create" : "Add lyrics or a style prompt first"} onClick={() => fillCreate({ title: draft.title.trim(), lyrics, style })}>
            <Sparkles size={14} strokeWidth={2} />
            Use in Create
          </Button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-190 flex-col gap-4 px-8 pt-4 pb-24 max-md:px-4">
          <GrowArea
            ref={title}
            value={draft.title}
            maxLength={noteLimits.title}
            onChange={(e) => change({ title: e.target.value.replace(/\s*\n\s*/g, " ") })}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              enter();
            }}
            placeholder="Title"
            aria-label="Note title"
            className="px-1 text-3xl leading-tight font-semibold tracking-tight text-foreground-primary"
          />
          {blocks.map((block, i) => (
            <div key={block.id} data-block={block.id}>
              <NoteBlockView
                block={block}
                first={i === 0}
                last={i === blocks.length - 1}
                focus={focusId === block.id}
                onChange={(part) => edit(block.id, part)}
                onMove={(by) => move(i, by)}
                onRemove={() => change({ blocks: blocks.filter((b) => b.id !== block.id) })}
              />
            </div>
          ))}
          {blocks.length < noteLimits.blocks && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {(["lyrics", "style", "text"] as const).map((kind) => {
                const { icon: Icon, name } = kinds[kind];
                return (
                  <Button key={kind} variant="secondary" size="sm" className="px-3.5 text-foreground-secondary hover:text-foreground-primary" onClick={() => add(kind)}>
                    <Icon size={14} strokeWidth={1.75} />
                    Add {name.toLowerCase()}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={removing}
        onOpenChange={setRemoving}
        title={`Delete ${noteTitle(now)}?`}
        description="The note and everything in it is gone for good."
        footer={
          <>
            <Button variant="tertiary" onClick={() => setRemoving(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setRemoving(false);
                void removeNote(id);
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
