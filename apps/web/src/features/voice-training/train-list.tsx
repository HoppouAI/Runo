import { useState } from "react";
import { AlertTriangle, Dumbbell, Loader2, MicVocal, Play, Square, Trash2 } from "lucide-react";
import { useNavigate } from "react-router";
import { voicePresetInfo, type VoiceTraining, type VoiceTrainStatus } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration, formatRelative } from "@/lib/format";
import { useVoiceModels } from "@/features/voice-models/use-voice-models";
import { VoiceFace } from "@/features/voice-models/voice-card";
import { useVoiceStore } from "@/features/voice-models/voice-store";
import { TrainChart } from "./train-chart";
import { isTraining, useTrainingMutations, useVoiceTrainings } from "./use-voice-training";

const labels: Record<VoiceTrainStatus, string> = { waiting: "Waiting", vocals: "Getting the vocals", preparing: "Preparing", training: "Training", saving: "Saving", done: "Ready", stopped: "Stopped", failed: "Did not finish" };
const count = (n: number) => n.toLocaleString("en-US");

function leftText(seconds: number) {
  if (seconds < 60) return "under a minute left";
  const minutes = Math.round(seconds / 60);
  return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"} left`;
}

function line(t: VoiceTraining) {
  if (t.stopping) return "Stopping and keeping the best version so far";
  if (t.message) return t.message;
  if (t.status === "waiting") return "Starts in a moment";
  if (t.status === "training") return [`Step ${count(t.step)} of ${count(t.steps)}`, t.secondsLeft === null ? "" : leftText(t.secondsLeft)].filter(Boolean).join(", ");
  if (t.status === "done") return t.early ? `Stopped by itself at step ${count(t.step)}, kept step ${count(t.keptStep)}` : `Trained ${count(t.step)} steps, kept step ${count(t.keptStep)}`;
  if (t.status === "stopped") return `Stopped at step ${count(t.step)}`;
  return "";
}

function facts(t: VoiceTraining) {
  return [voicePresetInfo[t.preset].label, `${formatDuration(t.audioSeconds)} of audio`, t.card, !isTraining(t) && t.seconds > 0 ? `took ${formatDuration(t.seconds)}` : ""].filter(Boolean).join(", ");
}

function RemoveDialog({ training, onClose }: { training: VoiceTraining; onClose: () => void }) {
  const { remove } = useTrainingMutations();
  const live = isTraining(training);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={live ? `Cancel ${training.name}?` : `Remove ${training.name} from this list?`}
      description={live ? "This throws away what it learned so far. Use Stop instead to keep the best version." : training.canResume ? "Its saved progress goes too, so it cannot go on anymore. A finished voice stays in My Voices." : "The voice stays in My Voices."}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Go Back
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(training.id, { onSuccess: onClose, onError: (err) => toast.error(err.message) })}>
            {remove.isPending ? "Removing..." : live ? "Cancel Training" : "Remove"}
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}

function TrainingCard({ training: t }: { training: VoiceTraining }) {
  const { stop, resume } = useTrainingMutations();
  const voices = useVoiceModels().data?.voices ?? [];
  const setVoice = useVoiceStore((s) => s.set);
  const navigate = useNavigate();
  const [removing, setRemoving] = useState(false);
  const live = isTraining(t);
  const voice = voices.find((v) => v.id === t.voiceId);
  const failed = t.status === "failed";
  const onError = (err: Error) => void toast.error(err.message);
  const use = () => {
    if (!voice) return;
    setVoice({ voiceId: voice.id });
    void navigate("/voice");
  };
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-border-primary bg-background-glass-thin p-4">
      <header className="flex items-start gap-3">
        {voice ? (
          <VoiceFace id={voice.id} className="size-11" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-background-glass-thick text-foreground-tertiary">{live && t.status !== "waiting" ? <Loader2 size={18} className="animate-spin text-accent-brand" /> : <MicVocal size={18} strokeWidth={1.75} />}</span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-sm font-medium text-foreground-primary">{t.name}</h3>
          <p className="truncate text-xs tabular-nums text-foreground-tertiary" title={facts(t)}>
            {facts(t)}
          </p>
        </div>
        <span className="shrink-0 pt-0.5 text-xs text-foreground-tertiary">{live ? "" : formatRelative(t.createdAt)}</span>
      </header>
      <div className="flex flex-col gap-2" aria-live="polite">
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums">
          <span className={cn("font-medium", failed ? "text-accent-error" : t.status === "done" ? "text-accent-success" : "text-foreground-primary")}>{labels[t.status]}</span>
          <span className="min-w-0 text-foreground-secondary">{line(t)}</span>
        </p>
        {live && t.status !== "waiting" && (
          <div role="progressbar" aria-valuenow={Math.round(t.percent)} aria-valuemin={0} aria-valuemax={100} aria-label={labels[t.status]} className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
            <div style={{ width: `${Math.max(2, t.percent)}%` }} className="h-full rounded-full bg-accent-brand transition-[width] duration-500" />
          </div>
        )}
      </div>
      <TrainChart training={t} />
      {t.warnings.map((w) => (
        <p key={w} className="flex items-start gap-2 text-xs text-foreground-secondary">
          <AlertTriangle size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-accent-warning" />
          {w}
        </p>
      ))}
      <footer className="flex flex-wrap items-center gap-2">
        {voice && !live && (
          <Button variant="primary" size="sm" onClick={use}>
            Use This Voice
          </Button>
        )}
        {live && (
          <Button variant="standard" size="sm" disabled={t.stopping || t.status === "saving" || stop.isPending} onClick={() => stop.mutate(t.id, { onError })}>
            <Square size={12} fill="currentColor" strokeWidth={0} />
            Stop
          </Button>
        )}
        {t.canResume && (
          <Button variant="standard" size="sm" disabled={resume.isPending} onClick={() => resume.mutate(t.id, { onError })}>
            <Play size={12} fill="currentColor" strokeWidth={0} />
            {failed ? "Try Again" : t.step > 0 ? "Go On Training" : "Start Again"}
          </Button>
        )}
        <Button variant="tertiary" size="icon-xs" className="ml-auto text-foreground-inactive hover:text-foreground-primary" aria-label={live ? `Cancel ${t.name}` : `Remove ${t.name}`} title={live ? "Cancel" : "Remove"} onClick={() => setRemoving(true)}>
          <Trash2 size={15} strokeWidth={1.75} />
        </Button>
      </footer>
      {removing && <RemoveDialog training={t} onClose={() => setRemoving(false)} />}
    </article>
  );
}

export function TrainList() {
  const list = useVoiceTrainings();
  const trainings = list.data?.trainings ?? [];
  if (list.isPending) return <p className="py-10 text-center text-sm text-foreground-tertiary">Loading</p>;
  if (trainings.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
        <Dumbbell size={22} strokeWidth={1.75} className="text-foreground-tertiary" />
        <p className="text-sm font-medium text-foreground-primary">No voices trained yet</p>
        <p className="max-w-sm text-xs text-foreground-tertiary">Give the voice a name, add recordings of one person and press Start Training. You can close Runo in the meantime, it keeps going.</p>
      </div>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-3">
        {trainings.map((t) => (
          <TrainingCard key={t.id} training={t} />
        ))}
      </div>
    </div>
  );
}
