import { Settings } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { useEngineStatus } from "@/features/engine/use-engine";
import { backendOptions } from "@/features/setup/choices";
import { EngineLog } from "./engine-log";
import { MemorySection } from "./memory-section";
import { RunoEngineCard } from "./runo-engine-card";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

export function SystemTab({ settings, update, pending }: TabProps) {
  const megaReady = useEngineStatus().data?.megaReady ?? false;

  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, megaStems: d.megaStems, modelMemory: d.modelMemory, idleUnload: d.idleUnload, prewarm: d.prewarm });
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

      <SettingsSection title="Extras">
        <ToggleRow
          title="Mega split"
          body={megaReady ? "Adds a Mega split tab to Extract Stems that pulls up to 53 instruments out of a song with the MVSep Mega model. It is slow and wants a big graphics card, about as long as the song on a 12 GB card." : "Needs bs-roformer-mega53-mvsep-F16.gguf in the models folder. Without it the tab says the model is missing."}
          label="Mega split"
          checked={settings.megaStems}
          onChange={(megaStems) => update({ megaStems })}
        />
      </SettingsSection>

      <EngineLog />

      <ResetButton title="Reset hardware settings?" description="This puts the hardware backend, the video memory settings and Mega split back to their defaults." onReset={reset} disabled={pending} />
    </div>
  );
}
