import { useEffect, useState } from "react";
import type { Voice } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { VoiceArt } from "./voice-art";
import { useVoiceMutations } from "./use-voices";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  voice: Voice;
  onSaved?: (voice: Voice) => void;
};

export function VoiceDialog({ open, onOpenChange, voice, onSaved }: Props) {
  const { patch } = useVoiceMutations();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(voice.name);
    setDescription(voice.description);
  }, [open, voice]);

  const pending = patch.isPending;
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    patch.mutate(
      { id: voice.id, name: trimmed, description: description.trim() },
      {
        onSuccess: (saved) => {
          toast.success("Voice updated");
          onOpenChange(false);
          onSaved?.(saved);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit voice"
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={!name.trim() || pending}>
            {pending ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-2xl bg-background-fog-thin p-3">
        <VoiceArt seed={voice.artSeed} className="size-14" />
        <div className="min-w-0">
          <p className="text-xs text-foreground-tertiary">Based on</p>
          <p className="truncate text-sm font-medium">{voice.sourceTitle || "A deleted song"}</p>
        </div>
      </div>
      <Field label="Name">
        <Input autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="Voice name" />
      </Field>
      <Field label="Description" hint={`${description.length}/1000`}>
        <Textarea value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} placeholder="What this voice sounds like, shown in the picker" className="min-h-20" />
      </Field>
    </Dialog>
  );
}
