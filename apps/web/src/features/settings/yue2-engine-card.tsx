import { Loader2, Play, RotateCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useYue2Status } from "@/features/engine/use-engine";
import { useYue2Action } from "@/features/setup/use-setup";
import { Chip } from "./settings-section";
import { stateDot, StatusCard } from "./status-card";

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
  const names = [loaded?.lm ? loaded.lm : "", loaded?.vae ? "codec" : "", loaded?.transcriber ? "transcriber" : ""].filter(Boolean);

  const actions = (
    <>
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
    </>
  );

  const chips = (
    <>
      <Chip mono>{yue2.data?.device || "vulkan"}</Chip>
      <Chip mono>port {yue2.data?.port ?? 8090}</Chip>
      <Chip mono>{names.length > 0 ? `loaded: ${names.join(", ")}` : "nothing loaded"}</Chip>
    </>
  );

  return (
    <StatusCard dot={state === "missing" ? "bg-foreground-inactive" : (stateDot[state] ?? "bg-foreground-inactive")} title={`YuE2: ${humanState[state] ?? state}`} message={yue2.data?.message} actions={actions} chips={chips}>
      <p className="text-xs leading-5 text-foreground-tertiary">
        YuE2 keeps its weights in video memory once it has rendered something. An ACE-Step song stops it first to make room, and unless Model memory is on Unload after each step the reverse is true as well.
      </p>
    </StatusCard>
  );
}
