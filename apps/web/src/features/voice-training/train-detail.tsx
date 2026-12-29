import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, Dumbbell, MicVocal, Play, Square, Trash2 } from "lucide-react";
import { useNavigate } from "react-router";
import { voiceKindLabel, voiceOutlook, voicePresetInfo, type VoiceTraining, type VoiceTrainStatus } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { useVoiceModels } from "@/features/voice-models/use-voice-models";
import { VoiceFace } from "@/features/voice-models/voice-card";
import { useVoiceStore } from "@/features/voice-models/voice-store";
import { TrainChart } from "./train-chart";
import { count, finishText, statusLabel, statusTone, story } from "./train-text";
import { useTrainFurther } from "./use-train-further";
import { isTraining, useTrainingMutations } from "./use-voice-training";

const stages: { status: VoiceTrainStatus; label: string }[] = [
  { status: "vocals", label: "Audio" },
  { status: "preparing", label: "Preparing" },
  { status: "training", label: "Training" },
  { status: "saving", label: "Saving" },
];

export function TrainFace({ training, className }: { training: VoiceTraining; className: string }) {
  const voices = useVoiceModels().data?.voices ?? [];
  const voice = voices.find((v) => v.id === training.voiceId) ?? voices.find((v) => v.id === training.baseId);
  if (voice) return <VoiceFace id={voice.id} className={className} />;
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-background-glass-thick text-foreground-tertiary", className)}>
      <MicVocal className="size-2/5" strokeWidth={1.75} />
    </span>
  );
}

function RemoveDialog({ training, onClose }: { training: VoiceTraining; onClose: () => void }) {
  const { remove } = useTrainingMutations();
  const live = isTraining(training);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={live ? `Cancel ${training.name}?` : `Remove ${training.name} from this list?`}
      description={live ? "This throws away what it learned so far. Use Stop instead to keep the best version." : training.canResume ? "Its saved progress goes too, so it cannot go on anymore. A finished voice stays in My Voices." : training.recordings ? "The voice stays in My Voices. The recordings Runo kept to train it further are deleted." : "The voice stays in My Voices."}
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

function Actions({ training: t }: { training: VoiceTraining }) {
  const { stop, resume } = useTrainingMutations();
  const voices = useVoiceModels().data?.voices ?? [];
  const voice = voices.find((v) => v.id === t.voiceId);
  const from = voice ?? voices.find((v) => v.id === t.baseId);
  const further = useTrainFurther();
  const picked = useVoiceStore((s) => s.voiceId === t.voiceId);
  const setVoice = useVoiceStore((s) => s.set);
  const navigate = useNavigate();
  const [removing, setRemoving] = useState(false);
  const live = isTraining(t);
  const onError = (err: Error) => void toast.error(err.message);
  const use = () => {
    if (!voice) return;
    setVoice({ voiceId: voice.id });
    void navigate("/voice");
    toast.success(`${voice.name} is picked`);
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {t.canResume && (
        <Button variant="standard" disabled={resume.isPending} onClick={() => resume.mutate(t.id, { onError })}>
          <Play size={13} fill="currentColor" strokeWidth={0} />
          {t.status === "failed" ? "Try Again" : t.step > 0 ? "Resume Training" : "Start Again"}
        </Button>
      )}
      {live && (
        <Button variant="standard" disabled={t.stopping || t.status === "saving" || stop.isPending} onClick={() => stop.mutate(t.id, { onError })}>
          <Square size={13} fill="currentColor" strokeWidth={0} />
          Stop
        </Button>
      )}
      {from && t.kind === "hsvc" && further && !live && !t.canResume && (
        <Button variant="standard" title="Start from this voice and see if more training makes it better" onClick={() => further(from)}>
          <Dumbbell size={15} strokeWidth={2} />
          Train Further
        </Button>
      )}
      {voice && !live && (
        <Button variant={picked ? "standard" : "primary"} onClick={use}>
          {picked && <Check size={15} strokeWidth={2.5} />}
          {picked ? "Picked" : "Use This Voice"}
        </Button>
      )}
      <Button variant="tertiary" size="icon" className="text-foreground-inactive hover:text-foreground-primary" aria-label={live ? `Cancel ${t.name}` : `Remove ${t.name}`} title={live ? "Cancel" : "Remove"} onClick={() => setRemoving(true)}>
        <Trash2 size={17} strokeWidth={1.75} />
      </Button>
      {removing && <RemoveDialog training={t} onClose={() => setRemoving(false)} />}
    </div>
  );
}

function Stages({ training: t }: { training: VoiceTraining }) {
  const now = stages.findIndex((s) => s.status === t.status);
  const { stopAt } = voiceOutlook(t);
  const share = t.status === "training" ? (stopAt ? (t.step / stopAt) * 100 : 0) : t.percent;
  return (
    <ol className="grid shrink-0 grid-cols-[1fr_1fr_3fr_1fr] gap-2" aria-label="Progress">
      {stages.map((s, i) => (
        <li key={s.status} aria-current={i === now ? "step" : undefined} className="flex min-w-0 flex-col gap-1.5">
          <span className="h-1.5 overflow-hidden rounded-full bg-background-glass-thick">
            <span style={{ width: `${i < now ? 100 : i === now ? Math.max(4, Math.min(100, share)) : 0}%` }} className="block h-full rounded-full bg-accent-brand transition-[width] duration-500" />
          </span>
          <span className={cn("truncate text-xs", i === now ? "text-foreground-primary" : "text-foreground-tertiary")}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-foreground-tertiary">{label}</dt>
      <dd className="truncate text-base font-medium text-foreground-primary tabular-nums">{children}</dd>
      {note && <dd className="text-xs text-foreground-tertiary tabular-nums">{note}</dd>}
    </div>
  );
}

function Facts({ training: t }: { training: VoiceTraining }) {
  const o = voiceOutlook(t);
  const running = t.status === "training";
  const live = isTraining(t);
  const level = o.levelFrom !== null && t.step - o.gainStep >= 100;
  const lowest = t.points.length ? t.points.reduce((a, b) => (b.score < a.score ? b : a)) : null;
  const best = lowest?.score ?? 0;
  return (
    <dl className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(8.75rem,1fr))] gap-x-5 gap-y-5">
      {running && (
        <Fact label="Time left" note={o.stopAt < t.steps && o.secondsMost !== null ? `${formatDuration(o.secondsMost)} if it runs all the way` : undefined}>
          {finishText(o)}
        </Fact>
      )}
      {running && (
        <Fact label="Step" note={t.autoStop && o.stopAt < t.steps ? `${level ? "Likely stops" : "Could stop"} at ${count(o.stopAt)}` : undefined}>
          {count(t.step)} of {count(t.steps)}
        </Fact>
      )}
      {t.keptStep > 0 && (
        <Fact label={running ? "Best so far" : "Your voice"} note={lowest && lowest.step !== t.keptStep ? `As good as ${count(lowest.step)}, with more practice` : "The closest one"}>
          Step {count(t.keptStep)}
        </Fact>
      )}
      {t.baseId && t.startScore !== null && lowest && (
        <Fact label="Next to the old voice" note={`${t.startScore.toFixed(3)} before, ${best.toFixed(3)} now`}>
          {best < t.startScore && (live || t.voiceId) ? `${(((t.startScore - best) / t.startScore) * 100).toFixed(1)}% closer` : running ? "Not better yet" : "Not better"}
        </Fact>
      )}
      {t.points.length > 1 && o.gainStep > 0 && (
        <Fact label="Last real improvement" note={level ? "Leveled off after that" : "Still getting better"}>
          Step {count(o.gainStep)}
        </Fact>
      )}
      {t.points.length > 1 && (
        <Fact label="Overtraining" note={o.worseFrom === null ? (running ? "It is not getting worse" : "It never got clearly worse") : `${o.worseChecks} worse checks in a row`}>
          <span className={cn(o.worseFrom !== null && "text-accent-error")}>{o.worseFrom === null ? (running ? "No sign yet" : "None") : `Since step ${count(o.worseFrom)}`}</span>
        </Fact>
      )}
      {!running && t.seconds > 0 && (
        <Fact label="Took" note={t.early && t.steps > t.step ? `Skipped the last ${count(t.steps - t.step)} steps` : `${count(t.step)} steps`}>
          {formatDuration(t.seconds)}
        </Fact>
      )}
      {t.kind === "rvc" && t.pretrained && <Fact label="Pretrained model" note={t.rate ? `At ${t.rate / 1000}k` : undefined}>{t.pretrained}</Fact>}
      <Fact label="Audio" note={`${t.sources} ${t.sources === 1 ? "recording" : "recordings"}${t.epoch > 0 ? `, heard ${count(t.epoch)} times` : ""}`}>
        {formatDuration(t.audioSeconds)}
      </Fact>
      {t.card && (
        <Fact label="Graphics card" note={[t.stepMs > 0 ? `${count(t.stepMs)} ms a step` : "", t.memoryMb > 0 ? `${(t.memoryMb / 1024).toFixed(1)} GB used` : ""].filter(Boolean).join(", ") || undefined}>
          <span title={t.card}>{t.card.replace(/^NVIDIA (GeForce )?/, "")}</span>
        </Fact>
      )}
    </dl>
  );
}

export function TrainDetail({ training: t }: { training: VoiceTraining }) {
  const live = isTraining(t);
  const text = story(t);
  return (
    <article className="flex min-h-full min-w-0 flex-1 flex-col gap-6 p-6 max-md:gap-5 max-md:p-4">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3">
        <TrainFace training={t} className="size-14" />
        <div className="flex min-w-0 flex-1 basis-56 flex-col">
          <h2 className="truncate text-xl font-medium text-foreground-primary">{t.name}</h2>
          <p className="text-sm text-foreground-tertiary">
            <span className={cn("font-medium", statusTone(t))}>{statusLabel(t)}</span>, {voiceKindLabel[t.kind]}, {voicePresetInfo[t.preset].label}
            {t.where && `, on ${t.where}`}
            {t.baseName && `, started from ${t.baseName}`}
          </p>
        </div>
        <Actions training={t} />
      </header>
      {text && (
        <p className="max-w-[90ch] shrink-0 text-sm text-pretty text-foreground-secondary" aria-live="polite">
          {text}
        </p>
      )}
      {live && t.status !== "waiting" && <Stages training={t} />}
      <section className="flex min-h-72 flex-1 flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 max-md:min-h-64 max-md:p-3 md:max-h-[34rem]">
        <header className="flex shrink-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-sm font-medium" title="Runo keeps a little of your audio back and compares the voice with it every 50 steps">
            How far off the voice is
          </h3>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground-tertiary">
            <span>Lower is better</span>
            {t.baseId && t.startScore !== null && (
              <span className="flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-foreground-secondary" />
                Old voice
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-accent-brand" />
              Average
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-1 rounded-full bg-foreground-inactive" />
              Each check
            </span>
          </p>
        </header>
        <TrainChart training={t} />
      </section>
      {t.warnings.length > 0 && (
        <ul className="flex shrink-0 flex-col gap-1.5">
          {t.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-sm text-foreground-secondary">
              <AlertTriangle size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-accent-warning" />
              {w}
            </li>
          ))}
        </ul>
      )}
      <Facts training={t} />
    </article>
  );
}
