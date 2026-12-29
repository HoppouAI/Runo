import { useEffect, useRef, useState } from "react";
import { Dumbbell, Plus } from "lucide-react";
import { Link, useMatch } from "react-router";
import { voiceOutlook, type VoiceTraining } from "@runo/shared";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useElementWidth } from "@/lib/use-mobile";
import { TrainDetail, TrainFace } from "./train-detail";
import { useTrainStore } from "./train-store";
import { statusLabel, statusTone } from "./train-text";
import { isTraining, useCanTrain, useVoiceTrainings } from "./use-voice-training";

const sideRoom = 860;

function Row({ training: t, selected, onSelect }: { training: VoiceTraining; selected: boolean; onSelect: () => void }) {
  const { stopAt } = voiceOutlook(t);
  const share = t.status === "training" && stopAt ? (t.step / stopAt) * 100 : 0;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn("flex w-full min-w-56 shrink-0 items-center gap-3 rounded-xl p-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60", selected ? "bg-background-glass-thick" : "hover:bg-background-glass-thin")}
    >
      <TrainFace training={t} className="size-9" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground-primary">{t.name}</span>
        <span className="truncate text-xs text-foreground-tertiary tabular-nums">
          <span className={statusTone(t)}>{statusLabel(t)}</span>
          {t.status === "training" ? ` ${Math.min(99, Math.round(share))}%` : isTraining(t) ? "" : `, ${formatRelative(t.createdAt)}`}
        </span>
      </span>
    </button>
  );
}

function NewVoice({ className }: { className?: string }) {
  const fresh = useTrainStore((s) => s.fresh);
  const here = !!useMatch("/voice/train");
  const training = useTrainStore((s) => !s.base) && here;
  if (!useCanTrain() || training) return null;
  return (
    <Link to="/voice/train" onClick={fresh} className={buttonClass("standard", "sm", "pill", className)}>
      <Plus size={14} strokeWidth={2} />
      New Voice
    </Link>
  );
}

export function TrainList() {
  const list = useVoiceTrainings();
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box);
  const trainings = list.data?.trainings ?? [];
  const newest = trainings[0]?.id;
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [newest]);
  const shown = trainings.find((t) => t.id === picked) ?? trainings.find(isTraining) ?? trainings[0];
  const side = width >= sideRoom;

  return (
    <div ref={box} className={cn("flex min-h-0 flex-1", !side && "flex-col")}>
      {list.isPending ? (
        <p className="flex-1 py-10 text-center text-sm text-foreground-tertiary">Loading</p>
      ) : !shown ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
          <Dumbbell size={22} strokeWidth={1.75} className="text-foreground-tertiary" />
          <p className="text-sm font-medium text-foreground-primary">No voices trained yet</p>
          <p className="max-w-sm text-xs text-foreground-tertiary">Give the voice a name, add recordings of one person and press Start Training. You can close Runo in the meantime, it keeps going.</p>
          <NewVoice className="mt-2" />
        </div>
      ) : (
        <>
          {!side && trainings.length > 1 && (
            <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-primary p-2 scrollbar-hide [&>button]:w-auto">
              {trainings.map((t) => (
                <Row key={t.id} training={t} selected={t.id === shown.id} onSelect={() => setPicked(t.id)} />
              ))}
            </div>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
            <TrainDetail training={shown} />
          </div>
          {side && (
            <aside className="flex w-64 shrink-0 flex-col gap-2 border-l border-border-primary p-3">
              <div className="flex h-9 shrink-0 items-center justify-between pl-2">
                <h3 className="text-sm font-medium">Trainings</h3>
                <NewVoice />
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
                {trainings.map((t) => (
                  <Row key={t.id} training={t} selected={t.id === shown.id} onSelect={() => setPicked(t.id)} />
                ))}
              </div>
            </aside>
          )}
        </>
      )}
    </div>
  );
}
