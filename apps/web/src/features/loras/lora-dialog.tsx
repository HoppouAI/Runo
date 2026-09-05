import { useEffect, useState } from "react";
import type { Lora } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { useLoraMutations } from "./use-loras";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; lora: Lora };

export function LoraDialog({ open, onOpenChange, lora }: Props) {
  const { patch } = useLoraMutations();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(lora.name);
    setNotes(lora.notes);
  }, [open, lora]);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    patch.mutate(
      { id: lora.id, name: trimmed, notes: notes.trim() },
      {
        onSuccess: () => {
          toast.success("LoRA updated");
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit LoRA"
      description={`File: ${lora.id}`}
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={!name.trim() || patch.isPending}>
            {patch.isPending ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
      <Field label="Name">
        <Input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="Display name" />
      </Field>
      <Field label="Notes" hint={`${notes.length}/500`}>
        <Textarea value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Trigger words, what it does, the strength that works" className="min-h-20" />
      </Field>
    </Dialog>
  );
}
