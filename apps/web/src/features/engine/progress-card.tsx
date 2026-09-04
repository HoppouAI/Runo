import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Progress } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useCancelJob } from "@/features/songs/use-songs";
import { phaseLabel, progressFraction } from "./progress-store";

function useElapsed(since: string) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Ring({ fraction }: { fraction: number }) {
  const r = 8;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden="true">
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeWidth="2" className="text-background-fog-thick" />
      <circle cx="10" cy="10" r={r} fill="none" stroke="#fd429c" strokeWidth="2" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} className="transition-[stroke-dashoffset] duration-500" />
    </svg>
  );
}

export function ProgressCard({ progress, collapsed, queued }: { progress: Progress; collapsed: boolean; queued: number }) {
  const elapsed = useElapsed(progress.startedAt);
  const cancel = useCancelJob();
  const fraction = progressFraction(progress);
  const busy = progress.total === 0;
  const importing = progress.steps.includes("analyze");
  const current = progress.steps.indexOf(progress.phase);
  const detail = progress.detail || phaseLabel[progress.phase];

  if (collapsed) {
    return (
      <div title={`${progress.label}: ${detail}`} className="flex h-12 items-center justify-center">
        <span className="relative flex size-5 items-center justify-center">
          <Ring fraction={fraction} />
          <span className="absolute size-1.5 rounded-full bg-accent-orange animate-shimmer" />
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-border-primary bg-background-secondary p-3 animate-pop-in" aria-live="polite">
      <div className="flex items-center gap-2">
        <span className="size-2 shrink-0 rounded-full bg-accent-orange animate-shimmer" />
        <span className="text-[11px] font-medium tracking-wider text-foreground-tertiary uppercase">{importing ? "Importing" : "Generating"}</span>
        <span className="ml-auto font-mono text-[11px] text-foreground-tertiary tabular-nums">{elapsed}</span>
        <Button variant="tertiary" size="icon-xs" aria-label="Cancel generation" disabled={cancel.isPending} onClick={() => cancel.mutate(progress.jobId)} className="-mr-1 text-foreground-tertiary hover:text-foreground-primary">
          <X size={14} strokeWidth={2} />
        </Button>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium" title={progress.label}>
          {progress.label}
        </p>
        <p className="truncate text-xs text-foreground-tertiary">{detail}</p>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-background-fog-thick" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)}>
        <div className={cn("aura h-full rounded-full transition-[width] duration-500 ease-out", busy && "animate-shimmer")} style={{ width: `${Math.max(3, fraction * 100)}%` }} />
      </div>
      <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${progress.steps.length}, minmax(0, 1fr))` }}>
        {progress.steps.map((step, i) => {
          const state = i < current ? "done" : i === current ? "current" : "pending";
          return (
            <li key={step} className="flex flex-col items-center gap-1.5">
              <span className={cn("size-1.5 rounded-full", state === "done" && "bg-foreground-primary", state === "current" && "bg-accent-brand animate-shimmer", state === "pending" && "bg-background-fog-dense")} />
              <span className={cn("text-[10px] leading-none tracking-wide uppercase", state === "pending" ? "text-foreground-inactive" : "text-foreground-secondary")}>{phaseLabel[step]}</span>
            </li>
          );
        })}
      </ol>
      {queued > 0 && <p className="text-[11px] text-foreground-inactive">{queued === 1 ? "1 more waiting" : `${queued} more waiting`}</p>}
    </div>
  );
}
