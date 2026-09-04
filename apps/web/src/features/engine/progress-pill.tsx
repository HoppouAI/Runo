import { useId } from "react";
import { NavLink } from "react-router";
import { X } from "lucide-react";
import type { Progress } from "@opensuno/shared";
import { CountUp } from "@/components/ui/count-up";
import { useCancelJob } from "@/features/songs/use-songs";
import { progressFraction } from "./progress-store";

const phaseTitle: Record<Progress["phase"], string> = {
  queued: "Queued",
  compose: "Composing",
  encode: "Preparing",
  analyze: "Analyzing",
  render: "Rendering",
  decode: "Decoding",
  save: "Saving",
};

const unitFor: Partial<Record<Progress["phase"], string>> = { compose: "tokens", decode: "clips" };

function Ring({ fraction, percent }: { fraction: number; percent: number }) {
  const id = useId();
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center">
      <svg viewBox="0 0 36 36" className="size-9 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff6a00" />
            <stop offset="1" stopColor="#fd429c" />
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-background-fog-thick" />
        <circle cx="18" cy="18" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
      </svg>
      <span className="absolute font-mono text-[9px] leading-none font-medium text-foreground-primary">
        <CountUp to={percent} duration={0.6} />%
      </span>
    </span>
  );
}

export function ProgressPill({ progress, collapsed, queued }: { progress: Progress; collapsed: boolean; queued: number }) {
  const cancel = useCancelJob();
  const fraction = progressFraction(progress);
  const percent = Math.round(fraction * 100);
  const title = progress.clips > 1 ? `${phaseTitle[progress.phase]} clip ${progress.clip} of ${progress.clips}` : phaseTitle[progress.phase];
  const sub = progress.total > 0 ? `${progress.step}/${progress.total} ${unitFor[progress.phase] ?? "steps"}` : progress.detail || progress.label;
  const waiting = queued > 0 ? `, ${queued} more waiting` : "";

  if (collapsed) {
    return (
      <NavLink to="/settings/engine" title={`${title}, ${sub}`} className="flex h-12 items-center justify-center">
        <Ring fraction={fraction} percent={percent} />
      </NavLink>
    );
  }

  return (
    <div className="group relative">
      <NavLink to="/settings/engine" aria-live="polite" className="flex h-12 w-full items-center gap-3 rounded-full pr-10 pl-1.5 transition-colors hover:bg-background-glass-thin">
        <Ring fraction={fraction} percent={percent} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm leading-4 font-medium text-foreground-primary">{title}</span>
          <span className="truncate text-[11px] leading-3.5 text-foreground-tertiary">
            {sub}
            {waiting}
          </span>
        </span>
      </NavLink>
      <button
        type="button"
        aria-label="Cancel generation"
        disabled={cancel.isPending}
        onClick={() => cancel.mutate(progress.jobId)}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1.5 text-foreground-tertiary opacity-0 transition-opacity group-hover:opacity-100 hover:bg-background-glass-thick hover:text-foreground-primary focus-visible:opacity-100"
      >
        <X size={14} strokeWidth={2} />
      </button>
    </div>
  );
}
