import { NavLink } from "react-router";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "./use-engine";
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

export function EngineBadge({ collapsed }: { collapsed: boolean }) {
  const { data, isError } = useEngineStatus();
  const state = isError ? "error" : (data?.state ?? "stopped");
  const staff = useIsStaff();
  const to = state === "missing" ? "/setup" : "/settings/engine";
  const className = cn("flex h-12 w-full items-center gap-3 rounded-full px-4 text-sm font-medium text-foreground-tertiary transition-colors", staff && "hover:bg-background-glass-thin hover:text-foreground-primary", collapsed && "justify-center px-0");
  const body = (
    <>
      <span className="flex size-4.5 shrink-0 items-center justify-center">
        <span className={cn("size-2 rounded-full", colors[state])} />
      </span>
      {!collapsed && <span className="truncate">{labels[state]}</span>}
    </>
  );
  if (!staff) {
    return (
      <div title={labels[state]} className={className}>
        {body}
      </div>
    );
  }
  return (
    <NavLink to={to} title={labels[state]} className={className}>
      {body}
    </NavLink>
  );
}
