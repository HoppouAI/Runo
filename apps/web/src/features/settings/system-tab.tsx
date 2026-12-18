import { Cpu, MemoryStick, Monitor, ScrollText } from "lucide-react";
import { Settings } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { EngineLog } from "./engine-log";
import { GpuSection } from "./gpu-section";
import { MemorySection } from "./memory-section";
import { RunoEngineCard } from "./runo-engine-card";
import { ResetButton } from "./reset-button";
import { SectionSplit, type SplitItem } from "./section-split";
import type { TabProps } from "./settings-tabs";

export function SystemTab({ settings, update, pending }: TabProps) {
  const reset = () => {
    const d = Settings.parse({});
    update({ backend: d.backend, mainGpu: d.mainGpu, helperGpu: d.helperGpu, modelMemory: d.modelMemory, idleUnload: d.idleUnload, preload: d.preload });
    toast.success("Reset hardware settings");
  };

  const items: SplitItem[] = [
    { id: "engine", label: "Engine", blurb: "Status, start and stop", icon: Monitor, panel: <RunoEngineCard /> },
    { id: "card", label: "Graphics card", blurb: "Where every model runs", icon: Cpu, panel: <GpuSection settings={settings} update={update} /> },
    { id: "memory", label: "Video memory", blurb: "Keep, unload and preload", icon: MemoryStick, panel: <MemorySection settings={settings} update={update} /> },
    { id: "log", label: "Log", blurb: "What the engine printed", icon: ScrollText, panel: <EngineLog /> },
  ];

  const resetButton = <ResetButton inline title="Reset hardware settings?" description="This puts the hardware backend and the video memory settings back to their defaults." onReset={reset} disabled={pending} />;

  return <SectionSplit label="Engine" items={items} footer={resetButton} />;
}
