import { ModelMemory, Settings, decodeTiles, type DecodeTile, type EngineMode } from "@opensuno/shared";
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
import { OffloadSection } from "./offload-section";
import { ResetButton } from "./reset-button";
import { TextSetting } from "./setting-input";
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

const remoteState: Record<string, string> = {
  ready: "Connected and ready",
  starting: "Connecting",
  stopped: "Disconnected",
};

const modeOptions: { value: EngineMode; label: string; description: string }[] = [
  { value: "local", label: "This computer", description: "OpenSuno starts and manages its own engine here." },
  { value: "remote", label: "Another server", description: "An ace-server you started somewhere else does the rendering." },
];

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
  const remote = settings.engineMode === "remote";
  const vramBudget = engine.data?.features?.vramBudget ?? true;
  const start = useEngineAction("start");
  const stop = useEngineAction("stop");
  const restart = useEngineAction("restart");

  const state = engine.data?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const ditCount = engine.data?.models.dit.length ?? 0;
  const lmCount = engine.data?.models.lm.length ?? 0;
  const loadedCount = ditCount + lmCount;
  const loraCount = engine.data?.adapters.length ?? 0;

  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, decodeTile: d.decodeTile, modelMemory: d.modelMemory, autoStartEngine: d.autoStartEngine, engineMode: d.engineMode });
    toast.success("Reset engine settings");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-2xl bg-background-glass-thin p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className={cn("size-3.5 rounded-full shrink-0", dotColor[state] ?? "bg-foreground-inactive")} />
            <div className="flex flex-col">
              <span className="text-base font-medium text-foreground-primary">{(remote && remoteState[state]) || humanState[state] || state}</span>
              {engine.data?.message && <span className="text-xs wrap-anywhere text-foreground-tertiary">{engine.data.message}</span>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {state === "stopped" || state === "error" ? (
              <Button size="sm" disabled={busy} onClick={() => start.mutate()} className="gap-1.5">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                {remote ? "Connect" : "Start"}
              </Button>
            ) : (
              <Button size="sm" disabled={busy || state === "missing"} onClick={() => stop.mutate()} className="gap-1.5">
                <Square size={14} />
                {remote ? "Disconnect" : "Stop"}
              </Button>
            )}
            <Button size="sm" variant="tertiary" disabled={busy || state === "missing"} onClick={() => restart.mutate()} className="gap-1.5">
              <RotateCw size={14} className={cn(busy && "animate-spin")} />
              {remote ? "Reconnect" : "Restart"}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {remote ? (
            <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">remote server</span>
          ) : (
            <>
              <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
                {engine.data?.backend ?? settings.backend}
              </span>
              <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
                port {engine.data?.port ?? 8085}
              </span>
            </>
          )}
          <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
            {loadedCount} {loadedCount === 1 ? "model" : "models"} {remote ? "on the server" : "loaded"}
          </span>
          {remote && (
            <span className="rounded-md bg-background-glass-thick px-2 py-0.5 font-mono text-[11px] text-foreground-secondary">
              {loraCount} {loraCount === 1 ? "LoRA" : "LoRAs"}
            </span>
          )}
        </div>
      </div>

      <SettingsSection title="Where the engine runs" body="Songs can render on this computer or on an ace-server somewhere else, like a second PC or a rented GPU. YuE2 always runs here.">
        <SettingsRow title="Engine" body={remote ? "OpenSuno sends the work to the server below and leaves the local engine off." : "The engine in the bin folder, started and stopped by OpenSuno."}>
          <Select ariaLabel="Where the engine runs" value={settings.engineMode} onChange={(engineMode) => update({ engineMode })} options={modeOptions} />
        </SettingsRow>
        {remote && (
          <SettingsRow title="Server address" body="Like http://192.168.1.20:8085. The server uses its own models and LoRAs, and anyone who knows the address can use it, so keep it private.">
            <TextSetting
              ariaLabel="Engine server address"
              maxLength={300}
              placeholder="http://192.168.1.20:8085"
              className="w-72 text-left font-mono text-xs"
              value={settings.engineUrl}
              onCommit={(engineUrl) => update({ engineUrl })}
            />
          </SettingsRow>
        )}
      </SettingsSection>

      <OffloadSection settings={settings} update={update} />

      <Yue2EngineCard />

      <SettingsSection title="Behaviour" body={remote ? "The remote server has its own memory and decode settings, set them where you start it." : "How OpenSuno manages the background music engines."}>
        <SettingsRow title="Hardware" body="Changing this restarts the engines. YuE2 uses Vulkan, or the CPU when CPU is picked.">
          <Select
            ariaLabel="Hardware backend"
            value={settings.backend}
            onChange={(v) => update({ backend: v })}
            options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))}
          />
        </SettingsRow>
        {!remote && <LocalRows settings={settings} update={update} vramBudget={vramBudget} />}
      </SettingsSection>

      <section className="rounded-xl bg-background-glass-thin p-5">
        <EngineLog />
      </section>

      <ResetButton
        title="Reset engine settings?"
        description="This resets where the engine runs, hardware backend, decode tile, model memory and auto start settings back to defaults."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}

function LocalRows({ settings, update, vramBudget }: { settings: Settings; update: Props["update"]; vramBudget: boolean }) {
  return (
    <>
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
    </>
  );
}
