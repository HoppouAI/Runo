import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { Loader2, Play, RotateCw, Square } from "lucide-react";
import type { RunoStatus } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { engineKeys, useRunoStatus } from "@/features/engine/use-engine";
import { backendOptions } from "@/features/setup/choices";
import { Chip } from "./settings-section";
import { stateDot, StatusCard } from "./status-card";

const hostState: Record<string, string> = {
  ready: "Running",
  busy: "Running",
  starting: "Starting",
  stopped: "Stopped, starts on the first song",
  missing: "Not installed",
  error: "Something went wrong",
};

const modelState: Record<string, string> = {
  ready: "Loaded and ready",
  busy: "Making a song",
  starting: "Starting",
  stopped: "Idle",
  missing: "Not installed",
  error: "Failed",
};

function useRunoAction(action: "start" | "stop" | "restart") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<RunoStatus>(`/engine/runo/${action}`),
    onSuccess: (status) => {
      client.setQueryData(engineKeys.runo, status);
      void client.invalidateQueries({ queryKey: ["engine"] });
    },
    onError: (e) => toast.error(e.message),
  });
}

export function RunoEngineCard() {
  const runo = useRunoStatus();
  const start = useRunoAction("start");
  const stop = useRunoAction("stop");
  const restart = useRunoAction("restart");
  const s = runo.data;
  const state = s?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const running = state === "ready" || state === "busy" || state === "starting";

  const actions = state !== "missing" && (
    <>
      {running ? (
        <Button size="sm" disabled={busy} onClick={() => stop.mutate()} className="gap-1.5">
          <Square size={14} />
          Stop
        </Button>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => start.mutate()} className="gap-1.5">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
          Start
        </Button>
      )}
      <Button size="sm" variant="tertiary" disabled={busy || !running} onClick={() => restart.mutate()} className="gap-1.5">
        <RotateCw size={14} className={cn(busy && "animate-spin")} />
        Restart
      </Button>
    </>
  );

  const chips = s && (
    <>
      <Chip mono>{backendOptions.find((o) => o.value === s.backend)?.label ?? s.backend}</Chip>
      <Chip mono>port {s.port}</Chip>
    </>
  );

  return (
    <StatusCard dot={stateDot[state] ?? "bg-foreground-inactive"} title={`Runo engine: ${hostState[state] ?? state}`} message={s?.message} actions={actions || undefined} chips={chips || undefined}>
      {state === "missing" ? (
        <p className="text-xs leading-5 text-foreground-tertiary">
          The engine is not downloaded yet.{" "}
          <Link to="/setup" className="text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
            Run Setup
          </Link>{" "}
          to get it.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(s?.engines ?? []).map((e) => (
            <div key={e.name} className="flex items-start gap-2.5 rounded-xl bg-background-glass-thin px-3 py-2.5">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", e.state === "stopped" ? "bg-foreground-inactive" : (stateDot[e.state] ?? "bg-foreground-inactive"))} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-xs font-medium text-foreground-primary">{e.label}</span>
                <span className="text-[11px] wrap-anywhere text-foreground-tertiary">{e.message && e.state === "error" ? e.message : (modelState[e.state] ?? e.state)}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </StatusCard>
  );
}
