import { ModelMemory, Settings, decodeTiles, type DecodeTile } from "@opensuno/shared";
import { Loader2, Play, RotateCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useEngineStatus } from "@/features/engine/use-engine";
import { backendOptions } from "@/features/setup/choices";
import { useEngineAction } from "@/features/setup/use-setup";
import { EngineLog } from "./engine-log";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection } from "./settings-section";
import { Yue2EngineCard } from "./yue2-engine-card";

const dotColor: Record<string, string> = {
  ready: "bg-accent-success",
  busy: "bg-accent-warning",
  starting: "bg-accent-warning animate-pulse",
  stopped: "bg-foreground-inactive",
  missing: "bg-accent-error",
  error: "bg-accent-error",
};

const humanState: Record<string, string> = {
  ready: "Running and ready",
  busy: "Generating",
  starting: "Starting",
  stopped: "Stopped",
  missing: "Not installed",
  error: "Something went wrong",
};

const tileOptions: { value: string; label: string; description: string }[] = [
  { value: "0", label: "Auto", description: "Large on CUDA and CPU, Medium on Vulkan" },
  { value: "1024", label: "Large", description: "Fastest, needs about 9 GB free while decoding" },
  { value: "512", label: "Medium", description: "About 4.5 GB, the safe pick for 8 GB cards" },
  { value: "256", label: "Small", description: "About 2.5 GB, for 6 GB cards or shared memory" },
];

const memoryOptions: { value: ModelMemory; label: string; description: string }[] = [
  { value: "fit", label: "Keep what fits", description: "Models stay loaded while they fit, back to back covers skip reloading" },
  { value: "unload", label: "Unload after each step", description: "Least video memory, reloads every model on every song" },
  { value: "all", label: "Keep everything", description: "Fastest, needs a big card, can run out of memory when switching models" },
];

const toTile = (v: string): DecodeTile => decodeTiles.find((t) => t === Number(v)) ?? 0;

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

export function EngineTab({ settings, update, pending }: Props) {
  const engine = useEngineStatus();
  const vramBudget = engine.data?.features?.vramBudget ?? true;
  const start = useEngineAction("start");
  const stop = useEngineAction("stop");
  const restart = useEngineAction("restart");

  const state = engine.data?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const ditCount = engine.data?.models.dit.length ?? 0;
  const lmCount = engine.data?.models.lm.length ?? 0;
  const loadedCount = ditCount + lmCount;

  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, decodeTile: d.decodeTile, modelMemory: d.modelMemory, autoStartEngine: d.autoStartEngine });
    toast.success("Reset engine settings");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-2xl bg-background-glass-thin p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className={cn("size-3.5 rounded-full shrink-0", dotColor[state] ?? "bg-foreground-inactive")} />
            <div className="flex flex-col">
              <span className="text-base font-medium text-foreground-primary">{humanState[state] ?? state}</span>
              {engine.data?.message && <span className="text-xs text-foreground-tertiary">{engine.data.message}</span>}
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
          <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
            {engine.data?.backend ?? settings.backend}
          </span>
          <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
            port {engine.data?.port ?? 8085}
          </span>
          <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
            {loadedCount} {loadedCount === 1 ? "model loaded" : "models loaded"}
          </span>
        </div>
      </div>

      <Yue2EngineCard />

      <SettingsSection title="Behaviour" body="How OpenSuno manages the background music engines.">
        <SettingsRow title="Hardware" body="Changing this restarts the engines. YuE2 uses Vulkan, or the CPU when CPU is picked.">
          <Select
            ariaLabel="Hardware backend"
            value={settings.backend}
            onChange={(v) => update({ backend: v })}
            options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))}
          />
        </SettingsRow>
        <SettingsRow title="Decode tile" body="How much audio the codec turns into sound at once. Smaller tiles need less video memory and take a little longer. Pick a smaller one if the engine dies while Decoding audio.">
          <Select ariaLabel="Decode tile" value={String(settings.decodeTile)} onChange={(v) => update({ decodeTile: toTile(v) })} options={tileOptions} />
        </SettingsRow>
        <SettingsRow title="Model memory" body="What stays in video memory between songs. Keep what fits skips most reloading on a 12 GB card. Pick Unload after each step if you get out of memory errors. Changing this restarts the engine.">
          <Select ariaLabel="Model memory" value={settings.modelMemory} onChange={(v) => update({ modelMemory: v })} options={vramBudget ? memoryOptions : memoryOptions.map((o) => (o.value === "fit" ? { ...o, description: "Needs a newer engine build, works like Unload after each step until then" } : o))} />
        </SettingsRow>
        <SwitchRow
          title="Start the engine with OpenSuno"
          body="Otherwise it starts the first time you hit Create."
          label="Auto start engine"
          checked={settings.autoStartEngine}
          onChange={(v) => update({ autoStartEngine: v })}
        />
      </SettingsSection>

      <section className="rounded-xl bg-background-glass-thin p-5">
        <EngineLog />
      </section>

      <ResetButton
        title="Reset engine settings?"
        description="This resets hardware backend, decode tile, model memory and auto start settings back to defaults."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
