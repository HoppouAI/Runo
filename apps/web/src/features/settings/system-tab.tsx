import { Cpu, MemoryStick, Monitor, ScrollText } from "lucide-react";
import { Settings } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { backendOptions } from "@/features/setup/choices";
import { EngineLog } from "./engine-log";
import { MemorySection } from "./memory-section";
import { RunoEngineCard } from "./runo-engine-card";
import { ResetButton } from "./reset-button";
import { SectionSplit, type SplitItem } from "./section-split";
import { SettingsRow, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";

export function SystemTab({ settings, update, pending }: TabProps) {
  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, modelMemory: d.modelMemory, idleUnload: d.idleUnload, preload: d.preload });
    toast.success("Reset hardware settings");
  };

  const card = (
    <SettingsSection title="Graphics card" body="ACE-Step, YuE2 and Flash all run inside the Runo engine and share this card.">
      <SettingsRow title="Hardware" tag="Restarts the engine" body="Every model runs on what is picked here. Auto takes the fastest card it finds.">
        <Select ariaLabel="Hardware backend" value={settings.backend} onChange={(v) => update({ backend: v })} options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))} />
      </SettingsRow>
    </SettingsSection>
  );

  const items: SplitItem[] = [
    { id: "engine", label: "Engine", blurb: "Status, start and stop", icon: Monitor, panel: <RunoEngineCard /> },
    { id: "card", label: "Graphics card", blurb: "Where every model runs", icon: Cpu, panel: card },
    { id: "memory", label: "Video memory", blurb: "Keep, unload and preload", icon: MemoryStick, panel: <MemorySection settings={settings} update={update} /> },
    { id: "log", label: "Log", blurb: "What the engine printed", icon: ScrollText, panel: <EngineLog /> },
  ];

  return (
    <div className="flex flex-col gap-8">
      <SectionSplit label="Engine" items={items} />
      <ResetButton title="Reset hardware settings?" description="This puts the hardware backend and the video memory settings back to their defaults." onReset={reset} disabled={pending} />
    </div>
  );
}
