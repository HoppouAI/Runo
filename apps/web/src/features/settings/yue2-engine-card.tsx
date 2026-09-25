import { Loader2, Play, RotateCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useYue2Status } from "@/features/engine/use-engine";
import { useYue2Action } from "@/features/setup/use-setup";

const dotColor: Record<string, string> = {
  ready: "bg-accent-success",
  busy: "bg-accent-warning",
  starting: "bg-accent-warning animate-pulse",
  stopped: "bg-foreground-inactive",
  missing: "bg-foreground-inactive",
  error: "bg-accent-error",
};

const humanState: Record<string, string> = {
  ready: "Running and ready",
  busy: "Generating",
  starting: "Starting",
  stopped: "Stopped, starts on the first YuE2 song",
  missing: "Not installed",
  error: "Something went wrong",
};

export function Yue2EngineCard() {
  const yue2 = useYue2Status();
  const start = useYue2Action("start");
  const stop = useYue2Action("stop");
  const restart = useYue2Action("restart");
  const state = yue2.data?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const loaded = yue2.data?.loaded;
  const loadedNames = [loaded?.lm ? loaded.lm : "", loaded?.vae ? "codec" : "", loaded?.transcriber ? "transcriber" : ""].filter(Boolean);

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-background-glass-thin p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className={cn("size-3.5 shrink-0 rounded-full", dotColor[state] ?? "bg-foreground-inactive")} />
          <div className="flex flex-col">
            <span className="text-base font-medium text-foreground-primary">YuE2: {humanState[state] ?? state}</span>
            {yue2.data?.message && <span className="text-xs text-foreground-tertiary">{yue2.data.message}</span>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {state === "stopped" || state === "error" ? (
            <Button size="sm" disabled={busy} onClick={() => start.mutate()} className="gap-1.5">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Start
            </Button>
          ) : (
            <Button size="sm" disabled={busy || state === "missing"} onClick={() => stop.mutate()} className="gap-1.5">
              <Square size={14} />
              Stop
            </Button>
          )}
          <Button size="sm" variant="tertiary" disabled={busy || state === "missing"} onClick={() => restart.mutate()} className="gap-1.5">
            <RotateCw size={14} className={cn(busy && "animate-spin")} />
            Restart
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">{yue2.data?.device || "vulkan"}</span>
        <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">port {yue2.data?.port ?? 8090}</span>
        <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">{loadedNames.length > 0 ? `loaded: ${loadedNames.join(", ")}` : "nothing loaded"}</span>
      </div>
      <p className="text-xs text-foreground-tertiary">
        YuE2 keeps its weights in video memory once it has rendered something. An ACE-Step song stops it first to make room, and unless Model memory is on Unload after each step the reverse is true as well.
      </p>
    </div>
  );
}
