import { NavLink } from "react-router";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "./use-engine";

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
  busy: "Generating",
  starting: "Starting engine",
  stopped: "Engine stopped",
  missing: "Setup needed",
  error: "Engine error",
};

export function EngineBadge({ collapsed }: { collapsed: boolean }) {
  const { data, isError } = useEngineStatus();
  const state = isError ? "error" : (data?.state ?? "stopped");
  const to = state === "missing" ? "/setup" : "/settings";
  return (
    <NavLink
      to={to}
      title={labels[state]}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
        collapsed && "justify-center px-0",
      )}
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", colors[state])} />
      {!collapsed && <span className="truncate">{labels[state]}</span>}
    </NavLink>
  );
}
