import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { Loader2, MemoryStick, Play, RotateCw, Square } from "lucide-react";
import type { RunoStatus } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { engineKeys, useRunoStatus } from "@/features/engine/use-engine";
import { backendOptions } from "@/features/setup/choices";

const dot: Record<string, string> = {
  ready: "bg-accent-success",
  busy: "bg-accent-warning",
  starting: "bg-accent-warning animate-pulse",
  stopped: "bg-foreground-inactive",
  missing: "bg-accent-error",
  error: "bg-accent-error",
};

const hostState: Record<string, string> = {
  ready: "Running",
  busy: "Running",
  starting: "Starting",
  stopped: "Stopped, starts on the first song",
  missing: "Not installed",
  error: "Something went wrong",
};

const modelState: Record<string, string> = {
  ready: "Loaded",
  busy: "Making a song",
  starting: "Starting",
  stopped: "Idle",
  missing: "Not installed",
  error: "Failed",
};

const gb = (mb: number) => (mb / 1024).toFixed(1);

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

function useFreeMemory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ freed_mb: number; free_mb: number }>("/engine/free-memory"),
    onSuccess: (r) => {
      toast.success(r.freed_mb > 0 ? `Freed ${gb(r.freed_mb)} GB, ${gb(r.free_mb)} GB free now` : "Nothing was loaded");
      void client.invalidateQueries({ queryKey: ["engine"] });
    },
    onError: (e) => toast.error(e.message),
  });
}

function MemoryMeter({ device }: { device: NonNullable<RunoStatus["device"]> }) {
  const share = device.totalMb > 0 ? Math.min(1, device.usedMb / device.totalMb) : 0;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <span className="truncate text-xs text-foreground-secondary">{device.name}</span>
      <div role="meter" aria-label="Video memory in use" aria-valuemin={0} aria-valuemax={device.totalMb} aria-valuenow={device.usedMb} className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-background-glass-thick">
        <div className={cn("h-full rounded-full transition-[width] duration-500", share > 0.92 ? "bg-accent-warning" : "bg-foreground-secondary")} style={{ width: `${share * 100}%` }} />
      </div>
      <span className="shrink-0 text-xs text-foreground-tertiary tabular-nums">
        {gb(device.usedMb)} / {gb(device.totalMb)} GB
      </span>
    </div>
  );
}

export function RunoEngineCard() {
  const runo = useRunoStatus();
  const start = useRunoAction("start");
  const stop = useRunoAction("stop");
  const restart = useRunoAction("restart");
  const free = useFreeMemory();
  const s = runo.data;
  const state = s?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const running = state === "ready" || state === "busy" || state === "starting";
  const backend = s ? (backendOptions.find((o) => o.value === s.backend)?.label ?? s.backend) : "";

  return (
    <section aria-label="Runo engine" className="overflow-hidden rounded-2xl border border-border-primary bg-background-glass-thin">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className={cn("size-2 shrink-0 rounded-full", dot[state] ?? "bg-foreground-inactive")} />
          <span className="text-sm font-semibold text-foreground-primary">Runo engine</span>
          <span className="truncate text-sm text-foreground-tertiary">{hostState[state] ?? state}</span>
          {s?.version && running && <span className="hidden font-mono text-[11px] text-foreground-inactive sm:inline">{s.version}</span>}
        </div>
        {state !== "missing" && (
          <div className="flex shrink-0 items-center gap-1.5">
            {running && (
              <Button size="sm" variant="tertiary" disabled={busy || free.isPending} onClick={() => free.mutate()} className="gap-1.5">
                {free.isPending ? <Loader2 size={14} className="animate-spin" /> : <MemoryStick size={14} />}
                Free memory
              </Button>
            )}
            <Button size="sm" variant="tertiary" disabled={busy || !running} onClick={() => restart.mutate()} className="gap-1.5">
              <RotateCw size={14} className={cn(restart.isPending && "animate-spin")} />
              Restart
            </Button>
            {running ? (
              <Button size="sm" disabled={busy} onClick={() => stop.mutate()} className="gap-1.5">
                <Square size={13} />
                Stop
              </Button>
            ) : (
              <Button size="sm" disabled={busy} onClick={() => start.mutate()} className="gap-1.5">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                Start
              </Button>
            )}
          </div>
        )}
      </div>

      {s?.message && state === "error" && <p className="border-t border-border-primary px-4 py-2.5 text-xs wrap-anywhere text-accent-error">{s.message}</p>}

      {state === "missing" ? (
        <p className="border-t border-border-primary px-4 py-3 text-xs leading-5 text-foreground-tertiary">
          The engine is not downloaded yet.{" "}
          <Link to="/setup" className="text-foreground-secondary underline-offset-2 hover:text-foreground-primary hover:underline">
            Run Setup
          </Link>{" "}
          to get it.
        </p>
      ) : (
        <>
          <ul className="grid grid-cols-1 divide-y divide-border-primary border-t border-border-primary sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {(s?.engines ?? []).map((e) => (
              <li key={e.name} className="flex min-w-0 items-center gap-2 px-4 py-2.5">
                <span className={cn("size-1.5 shrink-0 rounded-full", dot[e.state] ?? "bg-foreground-inactive")} />
                <span className="truncate text-xs font-medium text-foreground-primary">{e.label}</span>
                <span className="ml-auto shrink-0 text-xs text-foreground-tertiary" title={e.state === "error" ? e.message : undefined}>
                  {modelState[e.state] ?? e.state}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-primary px-4 py-2.5">
            {s?.device ? <MemoryMeter device={s.device} /> : <span className="flex-1 text-xs text-foreground-tertiary">{running ? "Reading the graphics card" : "Graphics card info shows once the engine runs"}</span>}
            {s && (
              <span className="shrink-0 font-mono text-[11px] text-foreground-inactive">
                {backend} · port {s.port}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
