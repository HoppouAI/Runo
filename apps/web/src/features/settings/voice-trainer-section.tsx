import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { voiceTrainLimits, type VoiceTrainerCard } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { useTrainer } from "@/features/voice-training/use-voice-training";
import { PretrainedSection } from "./pretrained-section";
import { SettingsNote, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

const cardName = (c: VoiceTrainerCard) => `${c.name}, ${Math.round(c.totalMb / 1024)} GB`;

function RemoveTrainer({ onClose }: { onClose: () => void }) {
  const { remove } = useTrainer();
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Remove the voice trainer?"
      description="This frees the space it takes. Voices people already trained keep working, and you can install it again."
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onClose, onError: (err) => toast.error(err.message) })}>
            {remove.isPending ? "Removing..." : "Remove"}
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}

export function VoiceTrainerSection({ settings, update }: Pick<TabProps, "settings" | "update">) {
  const { status, install, cancel } = useTrainer();
  const [removing, setRemoving] = useState(false);
  const own = settings.voiceTraining;
  const set = (patch: Partial<typeof own>) => update({ voiceTraining: { ...own, ...patch } });
  if (!status || status.state === "unavailable") return null;
  const onError = (err: Error) => void toast.error(err.message);
  const ready = status.state === "ready";
  const outdated = ready && status.outdated;
  const installing = status.state === "installing";
  const usable = status.cards.filter((c) => c.supported && (c.enough || own.ignoreMinMemory));
  const cards = [{ value: "-1", label: "The one with the most free memory" }, ...status.cards.map((c) => ({ value: String(c.index), label: cardName(c), disabled: !c.supported || (!c.enough && !own.ignoreMinMemory) }))];

  return (
    <>
      <SettingsSection title="Voice training" body="Optional. Lets people train their own RVC and HSVC voices right in Runo. It has its own Python and PyTorch, so nothing else uses it or breaks without it.">
        <SettingsRow
          title={outdated ? "A newer trainer is out" : ready ? "Installed" : installing ? status.step || "Starting" : "Install the voice trainer"}
          body={outdated ? status.rvc ? "Voices you already trained stay. A stopped training starts over if you go on with it." : "This one can train RVC voices too. Voices you already trained stay. A stopped training starts over if you go on with it." : ready ? `Takes about ${status.gigabytes} GB. ${usable.length ? `Can use ${usable.map((c) => c.name).join(" and ")}.` : "None of your cards has enough memory."}` : installing ? "You can leave this page, it keeps going." : `Needs an NVIDIA card with 6 GB of memory or more and about ${status.gigabytes} GB of disk space.`}
        >
          {ready ? (
            <span className="flex items-center gap-2">
              {outdated && (
                <Button variant="primary" size="sm" disabled={install.isPending} onClick={() => install.mutate(undefined, { onError })}>
                  Update
                </Button>
              )}
              <Button variant="tertiary" size="sm" onClick={() => setRemoving(true)}>
                <Trash2 size={14} strokeWidth={2} />
                Remove
              </Button>
            </span>
          ) : installing ? (
            <span className="flex items-center gap-3 text-sm tabular-nums">
              <Loader2 size={14} className="animate-spin text-accent-brand" />
              {status.percent}%
              <Button variant="tertiary" size="sm" onClick={() => cancel.mutate()}>
                Cancel
              </Button>
            </span>
          ) : (
            <Button variant="primary" size="sm" disabled={install.isPending} onClick={() => install.mutate(undefined, { onError })}>
              Install
            </Button>
          )}
        </SettingsRow>
        {installing && (
          <div className="py-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
              <div style={{ width: `${Math.max(2, status.percent)}%` }} className="h-full bg-accent-brand transition-[width] duration-500" />
            </div>
          </div>
        )}
        {status.problem && (
          <div className="py-3">
            <SettingsNote tone="warning">{status.problem}</SettingsNote>
          </div>
        )}
        {ready && (
          <>
            {status.cards.length > 1 && (
              <SettingsRow title="Graphics card" body="Which card voices train on.">
                <Select ariaLabel="Graphics card for training" value={String(own.card)} onChange={(v) => set({ card: Number(v) })} options={cards} />
              </SettingsRow>
            )}
            <ToggleRow title="Train while songs are made" body="Off, training waits for the queue to empty and pauses when a new song comes in. Turn it on when training runs on a different card than your songs." label="Train while songs are made" checked={own.besideSongs} onChange={(besideSongs) => set({ besideSongs })} />
            <ToggleRow title="Ignore minimum memory" body="Lets cards with less than 6 GB try. It can run out of memory, then it goes on with fewer clips at a time or gives up." label="Ignore minimum memory" checked={own.ignoreMinMemory} onChange={(ignoreMinMemory) => set({ ignoreMinMemory })} />
            <SettingsRow title="Limits" body={`Every account can have ${voiceTrainLimits.waiting} voices training or waiting. They train one at a time.`}>
              {null}
            </SettingsRow>
          </>
        )}
        {removing && <RemoveTrainer onClose={() => setRemoving(false)} />}
      </SettingsSection>
      {ready && status.rvc && <PretrainedSection installed={status.pretrained} />}
    </>
  );
}
