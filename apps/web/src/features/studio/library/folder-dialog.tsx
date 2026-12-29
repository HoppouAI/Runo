import { useState } from "react";
import { studioColors, type StudioFolder, type StudioFolderKind } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { useLibraryActions } from "./use-folders";

export type FolderDraft = { kind: StudioFolderKind; parentId: string; folder?: StudioFolder };

const about = { folder: "Folders can hold projects, groups and more folders.", group: "A group keeps projects that belong together, like an EP, in one block." };

export function FolderDialog({ draft, close }: { draft: FolderDraft | null; close: () => void }) {
  const word = draft?.kind === "group" ? "group" : "folder";
  return (
    <Dialog open={draft !== null} onOpenChange={(o) => !o && close()} title={draft?.folder ? `Edit ${word}` : `New ${word}`} description={draft?.folder ? undefined : about[word]}>
      {draft && <FolderForm draft={draft} close={close} />}
    </Dialog>
  );
}

function FolderForm({ draft, close }: { draft: FolderDraft; close: () => void }) {
  const { addFolder, changeFolder } = useLibraryActions();
  const [name, setName] = useState(draft.folder?.name ?? "");
  const [color, setColor] = useState<(typeof studioColors)[number]>(studioColors.find((c) => c === draft.folder?.color) ?? studioColors[draft.kind === "group" ? 0 : 1]);
  const save = () => {
    const after = { onSuccess: close, onError: say };
    if (draft.folder) changeFolder.mutate({ id: draft.folder.id, name: name.trim(), color }, after);
    else addFolder.mutate({ name: name.trim(), color, kind: draft.kind, parentId: draft.parentId }, after);
  };
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) save();
      }}
    >
      <Input aria-label="Name" autoFocus value={name} maxLength={80} placeholder={draft.kind === "group" ? "Summer EP" : "Songs"} onChange={(e) => setName(e.target.value)} />
      {draft.kind === "folder" && (
        <div className="flex items-center gap-2" role="radiogroup" aria-label="Color">
          {studioColors.map((c, i) => (
            <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Color ${i + 1}`} onClick={() => setColor(c)} className={cn("size-6 rounded-full ring-offset-2 ring-offset-background-secondary", c === color && "ring-2 ring-foreground-primary")} style={{ background: c }} />
          ))}
        </div>
      )}
      <Button type="submit" variant="primary" className="self-end" disabled={!name.trim() || addFolder.isPending || changeFolder.isPending}>
        {draft.folder ? "Save" : "Create"}
      </Button>
    </form>
  );
}
