import { useEffect, useState } from "react";
import type { Song, Voice } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { VoiceArt } from "./voice-art";
import { useVoiceMutations } from "./use-voices";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  song?: Song | null;
  voice?: Voice | null;
  onSaved?: (voice: Voice) => void;
};

export function VoiceDialog({ open, onOpenChange, song, voice, onSaved }: Props) {
  const { create, patch } = useVoiceMutations();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const editing = !!voice;

  useEffect(() => {
    if (!open) return;
    setName(voice?.name ?? song?.title ?? "");
    setDescription(voice?.description ?? song?.caption ?? "");
  }, [open, song, voice]);

  const pending = create.isPending || patch.isPending;
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const done = (saved: Voice) => {
      toast.success(editing ? "Voice updated" : `Saved ${saved.name} as a voice`);
      onOpenChange(false);
      onSaved?.(saved);
    };
    const fail = (err: Error) => toast.error(err.message);
    if (voice) patch.mutate({ id: voice.id, name: trimmed, description: description.trim() }, { onSuccess: done, onError: fail });
    else if (song) create.mutate({ songId: song.id, name: trimmed, description: description.trim() }, { onSuccess: done, onError: fail });
  };

  const seed = voice?.artSeed ?? song?.artSeed ?? "";
  const from = voice?.sourceTitle || song?.title || "";

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit voice" : "Make a voice"}
      description={editing ? undefined : "New songs made with this voice borrow the singer and tone of this song. Works best on songs with clear lead vocals."}
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={!name.trim() || pending}>
            {pending ? "Saving..." : editing ? "Save" : "Make voice"}
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-2xl bg-background-fog-thin p-3">
        <VoiceArt seed={seed} className="size-14" />
        <div className="min-w-0">
          <p className="text-xs text-foreground-tertiary">Based on</p>
          <p className="truncate text-sm font-medium">{from || "A deleted song"}</p>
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
