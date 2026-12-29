import { useState } from "react";
import { Check, Dumbbell, MoreHorizontal, Pencil, Play, Star, Trash2 } from "lucide-react";
import { voiceKindLabel, type VoiceModel } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { ContextMenu, ContextMenuPopup, Menu, type MenuItemSpec } from "@/components/ui/menu";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatBytes, formatDuration, songArtUrl } from "@/lib/format";
import { count } from "@/features/voice-training/train-text";
import { useResumeTraining } from "@/features/voice-training/use-resume-training";
import { useTrainFurther } from "@/features/voice-training/use-train-further";
import { useVoiceMutations } from "./use-voice-models";

export function VoiceFace({ id, className }: { id: string; className?: string }) {
  return <img src={songArtUrl(id)} alt="" className={cn("shrink-0 rounded-full object-cover", className)} />;
}

export function voiceFacts(voice: VoiceModel) {
  const facts = [voice.epoch > 0 ? `${voice.epoch.toLocaleString("en-US")} epochs` : "", voice.trainedOn > 0 ? `${formatDuration(voice.trainedOn)} of audio` : "", voice.speakers.length > 1 ? `${voice.speakers.length} singers` : ""].filter(Boolean);
  return [voiceKindLabel[voice.kind], ...(facts.length ? facts : [formatBytes(voice.bytes)])].join(", ");
}

function EditVoice({ voice, onClose }: { voice: VoiceModel; onClose: () => void }) {
  const { patch } = useVoiceMutations();
  const [name, setName] = useState(voice.name);
  const [notes, setNotes] = useState(voice.notes);
  const save = () => {
    if (!name.trim()) return;
    patch.mutate({ id: voice.id, name: name.trim(), notes: notes.trim() }, { onSuccess: onClose, onError: (err) => toast.error(err.message) });
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Edit voice"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={!name.trim() || patch.isPending}>
            {patch.isPending ? "Saving..." : "Save"}
          </Button>
        </>
      }
    >
      <Field label="Name">
        <Input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
      </Field>
      <Field label="Notes" hint={`${notes.length}/500`}>
        <Textarea value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Which pitch works, what it was trained on" className="min-h-20" />
      </Field>
    </Dialog>
  );
}

function DeleteVoice({ voice, onClose }: { voice: VoiceModel; onClose: () => void }) {
  const { remove } = useVoiceMutations();
  const go = () =>
    remove.mutate(voice.id, {
      onSuccess: () => {
        onClose();
        toast.success(`Deleted ${voice.name}`);
      },
      onError: (err) => toast.error(err.message),
    });
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Delete ${voice.name}?`}
      description="This removes the voice file from Runo for good. Songs you made with it stay."
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={go} disabled={remove.isPending}>
            {remove.isPending ? "Deleting..." : "Delete"}
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}

export function VoiceCard({ voice, selected, onSelect }: { voice: VoiceModel; selected: boolean; onSelect: (voice: VoiceModel) => void }) {
  const { patch } = useVoiceMutations();
  const further = useTrainFurther();
  const resume = useResumeTraining(voice);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const star = () => patch.mutate({ id: voice.id, favorite: !voice.favorite }, { onError: (err) => toast.error(err.message) });
  const items: MenuItemSpec[] = [
    { label: selected ? "Already picked" : "Use This Voice", icon: <Check />, disabled: selected, onClick: () => onSelect(voice) },
    { label: voice.favorite ? "Remove from Favorites" : "Add to Favorites", icon: <Star />, onClick: star },
    { label: "Edit Name and Notes", icon: <Pencil />, onClick: () => setDialog("edit") },
    ...(resume ? [{ label: "Resume Training", icon: <Play />, disabled: resume.busy, onClick: resume.go }] : []),
    ...(further && !resume && voice.kind === "hsvc" ? [{ label: "Train Further", icon: <Dumbbell />, onClick: () => further(voice) }] : []),
    { type: "separator" },
    { label: "Delete", icon: <Trash2 />, danger: true, onClick: () => setDialog("delete") },
  ];
  return (
    <>
      <ContextMenu.Root>
        <ContextMenu.Trigger
          render={
            <div
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`Use ${voice.name}`}
              onClick={() => onSelect(voice)}
              onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(voice))}
              className={cn(
                "group flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
                selected ? "border-accent-brand/70 bg-background-glass-thick" : "border-border-primary bg-background-glass-thin hover:bg-background-glass-thick",
              )}
            />
          }
        >
          <span className="relative shrink-0">
            <VoiceFace id={voice.id} className="size-12" />
            {selected && (
              <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-accent-brand text-background-primary">
                <Check size={12} strokeWidth={3} />
              </span>
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-sm font-medium text-foreground-primary">{voice.name}</span>
            <span className="truncate text-xs tabular-nums text-foreground-tertiary">{voiceFacts(voice)}</span>
            {voice.notes && <span className="truncate text-xs text-foreground-secondary">{voice.notes}</span>}
            {resume && (
              <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1" onClick={(e) => e.stopPropagation()}>
                <Button variant="standard" size="xs" disabled={resume.busy} onClick={resume.go}>
                  <Play size={11} fill="currentColor" strokeWidth={0} />
                  Resume Training
                </Button>
                <span className="text-xs tabular-nums text-foreground-tertiary">
                  Stopped at {count(resume.training.step)} of {count(resume.training.steps)} steps
                </span>
              </span>
            )}
          </span>
          <span className="flex shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="tertiary"
              size="icon-xs"
              aria-pressed={voice.favorite}
              aria-label={voice.favorite ? `Remove ${voice.name} from favorites` : `Add ${voice.name} to favorites`}
              onClick={star}
              className={voice.favorite ? "text-accent-brand" : "text-foreground-inactive hover:text-foreground-secondary"}
            >
              <Star size={15} strokeWidth={1.75} fill={voice.favorite ? "currentColor" : "none"} />
            </Button>
            <Menu
              items={items}
              trigger={
                <Button variant="tertiary" size="icon-xs" aria-label={`${voice.name} options`} className="text-foreground-inactive hover:text-foreground-primary">
                  <MoreHorizontal size={15} strokeWidth={1.75} />
                </Button>
              }
            />
          </span>
        </ContextMenu.Trigger>
        <ContextMenuPopup items={items} />
      </ContextMenu.Root>
      {dialog === "edit" && <EditVoice voice={voice} onClose={() => setDialog(null)} />}
      {dialog === "delete" && <DeleteVoice voice={voice} onClose={() => setDialog(null)} />}
    </>
  );
}
