import { useId, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { NavLink } from "react-router";
import { cn } from "@/lib/cn";
import { sidebarFade } from "@/lib/sidebar-fade";
import type { RunoStatus } from "@runo/shared";
import { useRunoStatus } from "./use-engine";
import { shortTime, useMyQueue, type MyQueue } from "./my-queue";
import { useIsStaff } from "@/features/auth/use-auth";

const labels: Record<string, string> = {
  ready: "Engine ready",
  busy: "Engine busy",
  starting: "Starting engine",
  stopped: "Engine stopped",
  missing: "Setup needed",
  error: "Engine error",
};

const notes: Record<string, string> = {
  starting: "Loading models",
  stopped: "Songs wait until it starts",
  missing: "Finish setup to make songs",
  error: "Songs wait until it is fixed",
};

type Line = { title: string; note: string };

function lineFor(state: string, mine: MyQueue | null, others: number): Line {
  if (state !== "ready" && state !== "busy") return { title: labels[state] ?? state, note: mine ? `${mine.jobs} waiting` : (notes[state] ?? "") };
  if (!mine) return { title: labels[state] ?? state, note: others > 0 ? `${others} in the queue` : "" };
  const more = mine.jobs > 1 ? `${mine.jobs} jobs` : "";
  if (mine.running) return { title: mine.queued > 0 ? `Generating, ${mine.queued} more queued` : "Generating", note: `${more ? `${more}, all` : ""} done in ${shortTime(mine.doneIn)}`.trim() };
  return { title: `#${mine.position} in queue`, note: `${more ? `${more}, all` : ""} done in ${shortTime(mine.doneIn)}`.trim() };
}

type RingProps = { fraction?: number; spin?: string; center: ReactNode };

function Ring({ fraction = 0, spin, center }: RingProps) {
  const id = useId();
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative flex size-4.5 shrink-0 items-center justify-center">
      <span className="absolute flex size-7 items-center justify-center">
        <svg viewBox="0 0 60 60" className={cn("size-7 -rotate-90", spin && "animate-spin")} aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#c98a1b" />
              <stop offset="1" stopColor="#f0c062" />
            </linearGradient>
          </defs>
          <circle cx="30" cy="30" r={r} fill="none" stroke="currentColor" strokeWidth="5" className="text-foreground-primary/15" />
          {spin ? (
            <circle cx="30" cy="30" r={r} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * 0.75} className={spin} />
          ) : (
            fraction > 0 && <circle cx="30" cy="30" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
          )}
        </svg>
        <span className="absolute flex items-center justify-center font-mono text-[9px] leading-none font-medium text-foreground-primary">{center}</span>
      </span>
    </span>
  );
}

function stateRing(state: string, mine: MyQueue | null) {
  if ((state === "ready" || state === "busy") && mine) {
    return mine.running ? <Ring fraction={Math.min(0.99, mine.fraction)} center={`${Math.round(Math.min(0.99, mine.fraction) * 100)}%`} /> : <Ring center={`#${mine.position}`} />;
  }
  if (state === "ready") return <Ring center={<Check size={11} strokeWidth={3} className="text-accent-green" />} />;
  if (state === "busy") return <Ring spin="text-accent-orange" center={null} />;
  if (state === "starting") return <Ring spin="text-accent-warning" center={null} />;
  return <Ring center={<X size={11} strokeWidth={3} className={state === "error" ? "text-accent-error" : "text-foreground-tertiary"} />} />;
}

function runoState(s: RunoStatus | undefined) {
  if (!s) return "stopped";
  if (s.state === "missing" || s.state === "error") return s.state;
  if (s.engines.some((e) => e.state === "busy")) return "busy";
  if (s.state === "starting" || s.engines.some((e) => e.state === "starting")) return "starting";
  return "ready";
}

export function EngineBadge({ collapsed }: { collapsed: boolean }) {
  const { data, isError } = useRunoStatus();
  const { mine, others } = useMyQueue();
  const state = isError ? "error" : runoState(data);
  const staff = useIsStaff();
  const to = state === "missing" ? "/setup" : "/settings/system";
  const alive = state === "ready" || state === "busy";
  const line = lineFor(state, mine, others);
  const tip = line.note ? `${line.title}, ${line.note}` : line.title;
  const className = cn("flex h-12 w-full items-center gap-3 overflow-hidden rounded-full px-[15px] text-sm font-medium text-foreground-tertiary transition-colors", staff && "hover:bg-background-glass-thin hover:text-foreground-primary");
  const body = (
    <>
      {stateRing(state, mine)}
      <span className={cn("flex w-40 shrink-0 flex-col", sidebarFade(collapsed))}>
        <span className={cn("truncate leading-5", alive && mine && "text-foreground-primary")}>{line.title}</span>
        {line.note && <span className="truncate text-xs leading-4 font-normal text-foreground-tertiary">{line.note}</span>}
      </span>
    </>
  );
  if (!staff) {
    return (
      <div title={tip} className={className}>
        {body}
      </div>
    );
  }
  return (
    <NavLink to={to} title={tip} className={className}>
      {body}
    </NavLink>
  );
}
