import { Settings } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { backendOptions } from "@/features/setup/choices";
import { EngineLog } from "./engine-log";
import { MemorySection } from "./memory-section";
import { RunoEngineCard } from "./runo-engine-card";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";

export function SystemTab({ settings, update, pending }: TabProps) {
  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, modelMemory: d.modelMemory, idleUnload: d.idleUnload, prewarm: d.prewarm });
    toast.success("Reset hardware settings");
  };

  return (
    <div className="flex flex-col gap-8">
      <RunoEngineCard />

      <SettingsSection title="Graphics card" body="ACE-Step, YuE2 and Flash all run inside the Runo engine and share this card.">
        <SettingsRow title="Hardware" tag="Restarts the engine" body="Every model runs on what is picked here. Auto takes the fastest card it finds.">
          <Select ariaLabel="Hardware backend" value={settings.backend} onChange={(v) => update({ backend: v })} options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))} />
        </SettingsRow>
      </SettingsSection>

      <MemorySection settings={settings} update={update} />

      <EngineLog />

      <ResetButton title="Reset hardware settings?" description="This puts the hardware backend and the video memory settings back to their defaults." onReset={reset} disabled={pending} />
    </div>
  );
}
