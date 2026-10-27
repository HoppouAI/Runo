import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export const stateDot: Record<string, string> = {
  ready: "bg-accent-success",
  busy: "bg-accent-warning",
  starting: "bg-accent-warning animate-pulse",
  stopped: "bg-foreground-inactive",
  missing: "bg-accent-error",
  error: "bg-accent-error",
};

type Props = { dot: string; title: string; message?: string; actions?: ReactNode; chips?: ReactNode; children?: ReactNode };

export function StatusCard({ dot, title, message, actions, chips, children }: Props) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border-primary bg-background-glass-thin p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex size-3.5 shrink-0 items-center justify-center">
            <span className={cn("absolute inset-0 rounded-full opacity-25 blur-[3px]", dot)} />
            <span className={cn("relative size-2.5 rounded-full", dot)} />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="text-[15px] font-semibold text-foreground-primary">{title}</span>
            {message && <span className="text-xs wrap-anywhere text-foreground-tertiary">{message}</span>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {chips && <div className="flex flex-wrap items-center gap-2">{chips}</div>}
      {children}
    </div>
  );
}
