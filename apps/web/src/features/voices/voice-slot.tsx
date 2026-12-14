import { useState } from "react";
import { Mic2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { useCreateStore } from "@/features/create/create-store";
import { useFlashStatus } from "@/features/engine/use-engine";
import { useModelEngine, useScoreEngine, useSettings } from "@/features/setup/use-setup";
import { useVoice } from "./use-voices";
import { VoiceArt } from "./voice-art";
import { VoiceBrowser } from "./voice-browser";
import { CarryOverPill, pillClass, SoundReferenceCard, SoundReferencePill } from "./sound-reference";

export function VoicePickerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const voiceId = useCreateStore((s) => s.voiceId);
  const set = useCreateStore((s) => s.set);
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} label="Voice" className="max-w-lg rounded-4xl">
      <div className="relative px-5 pt-5 pb-4">
        <h2 className="text-base font-medium">Voice</h2>
        <DialogClose className="absolute top-4 right-4" />
      </div>
      <VoiceBrowser
        selectedId={voiceId}
        onSelect={(voice) => {
          set({ voiceId: voice.id, reference: null });
          onOpenChange(false);
        }}
        className="h-125 max-h-[calc(90dvh-5rem)]"
      />
    </DialogShell>
  );
}

export function VoiceSlot() {
  const voiceId = useCreateStore((s) => s.voiceId);
  const reference = useCreateStore((s) => s.reference);
  const hasAudio = useCreateStore((s) => !!s.audio);
  const set = useCreateStore((s) => s.set);
  const yue2 = useScoreEngine();
  const flash = useModelEngine() === "flash";
  const installed = useFlashStatus().data?.installed;
  const translator = !!(installed?.translator || installed?.encoder);
  const allowed = useSettings().data?.flash.voicePick ?? false;
  const { voice } = useVoice(voiceId);
  const [open, setOpen] = useState(false);
  const picked = !!voiceId || !!reference;
  if (flash) return hasAudio || !translator || !allowed ? null : reference ? <SoundReferenceCard carry /> : <CarryOverPill />;
  if (yue2 || (!picked && !hasAudio)) return null;

  if (reference) return <SoundReferenceCard />;

  if (!voiceId) {
    return (
      <>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen(true)} aria-label="Add voice" className={pillClass}>
            <Plus size={16} strokeWidth={2} />
            Voice
          </button>
          {hasAudio && <SoundReferencePill />}
        </div>
        <VoicePickerDialog open={open} onOpenChange={setOpen} />
      </>
    );
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-background-fog-thin p-2 pr-3">
        {voice ? <VoiceArt seed={voice.artSeed} className="size-11" /> : <Mic2 size={18} strokeWidth={1.75} className="mx-3 text-foreground-tertiary" />}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-foreground-tertiary">Voice</p>
          <p className="truncate text-sm font-medium">{voice ? voice.name : "This voice was deleted"}</p>
        </div>
        <Button variant="tertiary" size="sm" onClick={() => setOpen(true)}>
          Change
        </Button>
        <Button variant="tertiary" size="icon-sm" aria-label="Remove voice" onClick={() => set({ voiceId: null })}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <VoicePickerDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
