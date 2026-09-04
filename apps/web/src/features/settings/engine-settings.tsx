import { tierInfo, type LmSize, type ModelTier, type Settings } from "@opensuno/shared";
import { Loader2, Play, RotateCw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { useEngineStatus } from "@/features/engine/use-engine";
import { backendOptions, lmOptions } from "@/features/setup/choices";
import { useDownloadModels, useEngineAction, useSetupState } from "@/features/setup/use-setup";
import { SettingsSection, SettingsRow } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function EngineSettings({ settings, update }: Props) {
  const engine = useEngineStatus();
  const setup = useSetupState();
  const start = useEngineAction("start");
  const stop = useEngineAction("stop");
  const restart = useEngineAction("restart");
  const download = useDownloadModels();
  const state = engine.data?.state ?? "stopped";
  const busy = start.isPending || stop.isPending || restart.isPending || state === "starting";
  const installedTiers = setup.data?.installedTiers ?? [];
  const installedLm = setup.data?.installedLm ?? [];
  const qualityOptions = setup.data?.qualityOptions;
  const installedQualities = setup.data?.installedQualities ?? {};
  const ditOptions = (tier: ModelTier) => qualityOptions?.dit[tier] ?? [];
  const lmOptionsFor = (size: LmSize) => qualityOptions?.lm[size] ?? [];

  return (
    <>
      <SettingsSection title="Models" body="Which sound model and composer OpenSuno uses for new songs.">
        <SettingsRow title="Sound model" body={tierInfo[settings.modelTier].blurb}>
          <Select
            ariaLabel="Sound model"
            value={settings.modelTier}
            onChange={(v) => update({ modelTier: v })}
            options={Object.values(tierInfo).map((t) => ({
              value: t.tier,
              label: t.label,
              description: installedTiers.includes(t.tier) ? t.blurb : `Not installed, ${t.sizeGb} GB`,
            }))}
          />
        </SettingsRow>
        <SettingsRow title="Sound model quality" body="Bigger files and more video memory for the last bit of fidelity.">
          <Select
            ariaLabel="Sound model quality"
            value={settings.modelQuality}
            onChange={(v) => update({ modelQuality: v })}
            options={ditOptions(settings.modelTier).map((o) => ({
              value: o.quality,
              label: o.quality,
              description: (installedQualities[settings.modelTier] ?? []).includes(o.quality) ? "Installed" : `${o.sizeGb} GB`,
            }))}
          />
        </SettingsRow>
        {!(installedQualities[settings.modelTier] ?? []).includes(settings.modelQuality) && (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-accent-warning/10 px-4 py-3 text-sm text-foreground-secondary">
            <span>The {tierInfo[settings.modelTier].label} model at {settings.modelQuality} is not downloaded yet.</span>
            <Button size="sm" variant="primary" disabled={download.isPending} onClick={() => download.mutate({ tiers: [settings.modelTier], modelQuality: settings.modelQuality })}>
              Download
            </Button>
          </div>
        )}
        <SettingsRow title="Composer" body="Writes lyrics and plans the arrangement before the audio model runs.">
          <Select
            ariaLabel="Composer size"
            value={settings.lmSize}
            onChange={(v) => update({ lmSize: v })}
            options={lmOptions.map((o) => ({
              value: o.value,
              label: o.label,
              description: installedLm.includes(o.value) ? o.body : `Not installed, ${o.sizeGb} GB`,
            }))}
          />
        </SettingsRow>
        <SettingsRow title="Composer quality" body="Same tradeoff as the sound model, applied to the composer.">
          <Select
            ariaLabel="Composer quality"
            value={settings.lmQuality}
            onChange={(v) => update({ lmQuality: v })}
            options={lmOptionsFor(settings.lmSize).map((o) => ({
              value: o.quality,
              label: o.quality,
              description: (installedQualities[settings.lmSize] ?? []).includes(o.quality) ? "Installed" : `${o.sizeGb} GB`,
            }))}
          />
        </SettingsRow>
        {!(installedQualities[settings.lmSize] ?? []).includes(settings.lmQuality) && (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-accent-warning/10 px-4 py-3 text-sm text-foreground-secondary">
            <span>This composer quality is not downloaded yet.</span>
            <Button size="sm" variant="primary" disabled={download.isPending} onClick={() => download.mutate({ lm: settings.lmSize, lmQuality: settings.lmQuality })}>
              Download
            </Button>
          </div>
        )}
      </SettingsSection>

      <SettingsSection title="Engine" body="The music engine runs as a separate process next to OpenSuno.">
        <SettingsRow title="Status" body={engine.data?.message || labelFor(state)}>
          <div className="flex items-center gap-2">
            {state === "stopped" || state === "error" ? (
              <Button size="sm" disabled={busy} onClick={() => start.mutate()}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Start
              </Button>
            ) : (
              <Button size="sm" disabled={busy || state === "missing"} onClick={() => stop.mutate()}>
                <Square size={14} /> Stop
              </Button>
            )}
            <Button size="sm" variant="tertiary" disabled={busy || state === "missing"} onClick={() => restart.mutate()}>
              <RotateCw size={14} /> Restart
            </Button>
          </div>
        </SettingsRow>
        <SettingsRow title="Hardware" body="Changing this restarts the engine.">
          <Select
            ariaLabel="Hardware backend"
            value={settings.backend}
            onChange={(v) => update({ backend: v })}
            options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))}
          />
        </SettingsRow>
        <SwitchRow
          title="Keep models loaded"
          body="Faster back to back songs, uses more video memory. Turn off if you get out of memory errors."
          label="Keep models loaded"
          checked={settings.keepLoaded}
          onChange={(v) => update({ keepLoaded: v })}
        />
        <SwitchRow
          title="Start the engine with OpenSuno"
          body="Otherwise it starts the first time you hit Create."
          label="Auto start engine"
          checked={settings.autoStartEngine}
          onChange={(v) => update({ autoStartEngine: v })}
        />
      </SettingsSection>
    </>
  );
}

function labelFor(state: string) {
  const labels: Record<string, string> = {
    ready: "Running and ready",
    busy: "Generating",
    starting: "Starting",
    stopped: "Stopped",
    missing: "Not installed. Open Setup to download it.",
    error: "Something went wrong",
  };
  return labels[state] ?? state;
}
