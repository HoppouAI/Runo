import { useId } from "react";
import { NavLink } from "react-router";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "./use-engine";
import { shortTime, useMyQueue, type MyQueue } from "./my-queue";
import { useIsStaff } from "@/features/auth/use-auth";

const colors: Record<string, string> = {
  ready: "bg-accent-green",
  busy: "bg-accent-orange animate-shimmer",
  starting: "bg-accent-warning animate-shimmer",
  stopped: "bg-foreground-inactive",
  missing: "bg-foreground-inactive",
  error: "bg-accent-error",
};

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

function Ring({ fraction, text }: { fraction: number; text: string }) {
  const id = useId();
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center">
      <svg viewBox="0 0 60 60" className="size-9 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff6a00" />
            <stop offset="1" stopColor="#fd429c" />
          </linearGradient>
        </defs>
        <circle cx="30" cy="30" r={r} fill="none" stroke="currentColor" strokeWidth="5" className="text-foreground-primary/15" />
        {fraction > 0 && <circle cx="30" cy="30" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - fraction)} className="transition-[stroke-dashoffset] duration-700 ease-out" />}
      </svg>
      <span className="absolute font-mono text-[10px] leading-none font-medium text-foreground-primary">{text}</span>
    </span>
  );
}

export function EngineBadge({ collapsed }: { collapsed: boolean }) {
  const { data, isError } = useEngineStatus();
  const { mine, others } = useMyQueue();
  const state = isError ? "error" : (data?.state ?? "stopped");
  const staff = useIsStaff();
  const to = state === "missing" ? "/setup" : "/settings/engine";
  const alive = state === "ready" || state === "busy";
  const line = lineFor(state, mine, others);
  const tip = line.note ? `${line.title}, ${line.note}` : line.title;
  const className = cn("flex h-12 w-full items-center gap-3 rounded-full px-4 text-sm font-medium text-foreground-tertiary transition-colors", staff && "hover:bg-background-glass-thin hover:text-foreground-primary", collapsed && "justify-center px-0");
  const percent = mine ? `${Math.round(Math.min(0.99, mine.fraction) * 100)}%` : "";
  const body = (
    <>
      {alive && mine ? (
        <Ring fraction={mine.running ? Math.min(0.99, mine.fraction) : 0} text={mine.running ? percent : `#${mine.position}`} />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center">
          <span className={cn("size-2 rounded-full", colors[state])} />
        </span>
      )}
      {!collapsed && (
        <span className="flex min-w-0 flex-col">
          <span className={cn("truncate", alive && mine && "text-foreground-primary")}>{line.title}</span>
          {line.note && <span className="truncate text-xs font-normal text-foreground-tertiary">{line.note}</span>}
        </span>
      )}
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
