import { useQuery } from "@tanstack/react-query";
import type { EngineDevice } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { api } from "@/lib/api";
import { backendOptions } from "@/features/setup/choices";
import { SettingsNote, SettingsRow, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";

function useDevices() {
  return useQuery({ queryKey: ["engine", "devices"], queryFn: () => api.get<{ devices: EngineDevice[] }>("/engine/devices"), staleTime: 30_000, select: (d) => d.devices });
}

const label = (d: EngineDevice) => `${d.description || d.name} (${d.name})`;
const memory = (d: EngineDevice) => `${Math.round(d.totalMb / 1024)} GB`;

export function GpuSection({ settings, update }: Omit<TabProps, "pending">) {
  const devices = (useDevices().data ?? []).filter((d) => settings.backend === "auto" || (settings.backend === "cuda" ? /^CUDA/i.test(d.name) : /^Vulkan/i.test(d.name)));
  const gpu = settings.backend !== "cpu";
  const options = (none: string, noneBody: string) => [{ value: "", label: none, description: noneBody }, ...devices.map((d) => ({ value: d.name, label: label(d), description: memory(d) }))];
  return (
    <SettingsSection title="Graphics card" body="ACE-Step, YuE2 and Flash all run inside the Runo engine.">
      <SettingsRow title="Hardware" tag="Restarts the engine" body="Every model runs on what is picked here. Auto takes the fastest card it finds.">
        <Select ariaLabel="Hardware backend" value={settings.backend} onChange={(v) => update({ backend: v, mainGpu: "", helperGpu: "" })} options={backendOptions.map((o) => ({ value: o.value, label: o.label, description: o.body }))} />
      </SettingsRow>
      {gpu && devices.length > 1 && (
        <>
          <SettingsRow title="Main card" tag="Restarts the models" body="The language models run here: Flash's composer, YuE2 and all of ACE-Step. Automatic takes the first card.">
            <Select ariaLabel="Main card" value={settings.mainGpu} onChange={(v) => update({ mainGpu: v })} options={options("Automatic", "The first card the engine finds")} />
          </SettingsRow>
          <SettingsRow title="Second card" tag="Restarts the models" body="Flash's renderer and audio decoder, YuE2's audio decoder, SheetSage2 and the audio tokenizer move here, so the main card only holds the language models and nothing has to take turns.">
            <Select ariaLabel="Second card" value={settings.helperGpu} onChange={(v) => update({ helperGpu: v })} options={options("Off", "Everything stays on the main card")} />
          </SettingsRow>
          {settings.helperGpu && settings.helperGpu === settings.mainGpu && <SettingsNote>The second card is the same as the main card, so nothing moves. Pick a different one.</SettingsNote>}
        </>
      )}
      {gpu && devices.length === 1 && <SettingsNote>Runo found one graphics card. With a second card you can put the decoders and SheetSage2 on it and keep the language models on this one.</SettingsNote>}
    </SettingsSection>
  );
}
