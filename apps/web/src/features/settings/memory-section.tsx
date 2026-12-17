import { idleUnloads, type IdleUnload, type ModelEngine, type ModelMemory } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { useSetupState } from "@/features/setup/use-setup";
import { MultiToggle, SettingsRow, SettingsSection } from "./settings-section";
import type { TabProps } from "./settings-tabs";

export const preloadOptions: { value: ModelEngine; label: string }[] = [
  { value: "ace", label: "ACE-Step v1.5" },
  { value: "yue2", label: "YuE2" },
  { value: "flash", label: "Flash" },
];

export function PreloadPicker({ value, onChange, only }: { value: ModelEngine[]; onChange: (v: ModelEngine[]) => void; only?: ModelEngine[] }) {
  const ready = useSetupState().data?.ready;
  const options = preloadOptions.filter((o) => !only || only.includes(o.value)).map((o) => ({ ...o, disabled: !only && !!ready && !ready[o.value] && !value.includes(o.value) }));
  return <MultiToggle label="Load at startup" value={value} options={options} onChange={onChange} />;
}

const memoryOptions: { value: ModelMemory; label: string; description: string }[] = [
  { value: "fit", label: "Keep what fits", description: "Models stay loaded while they fit, and load one after the other when they do not" },
  { value: "unload", label: "Low memory", description: "Only one big model on the card at a time, for 6 and 8 GB cards. Every song reloads" },
  { value: "all", label: "Keep everything", description: "Fastest, everything stays loaded, needs a big card" },
];

const idleOptions: { value: string; label: string; description: string }[] = [
  { value: "0", label: "Never", description: "Models stay loaded until another one needs the room" },
  { value: "2", label: "After 2 minutes", description: "Frees the card quickly, the next song after a break loads everything again" },
  { value: "5", label: "After 5 minutes", description: "Back to back songs stay fast, the card frees up after a short break" },
  { value: "15", label: "After 15 minutes", description: "Only frees the card when nobody has made anything for a while" },
  { value: "30", label: "After 30 minutes", description: "Keeps models around through slow stretches" },
];

const toIdle = (v: string): IdleUnload => idleUnloads.find((t) => t === Number(v)) ?? 0;

export function MemorySection({ settings, update }: Omit<TabProps, "pending">) {
  return (
    <SettingsSection title="Video memory" body="Shared by ACE-Step, YuE2 and Flash. When one model needs room, the others give up whatever they are not using.">
      <SettingsRow title="Model memory" tag="Restarts the models" body="What stays on the graphics card between songs. Pick Low memory if songs fail with out of memory errors or the card spills into system memory.">
        <Select ariaLabel="Model memory" value={settings.modelMemory} onChange={(v) => update({ modelMemory: v })} options={memoryOptions} />
      </SettingsRow>
      {settings.modelMemory !== "unload" && (
        <SettingsRow title="Free memory when idle" tag="Restarts the models" body="Unloads every model once nobody has made a song for this long, so games and other apps get the card back. The next song loads them again, which adds a few seconds.">
          <Select ariaLabel="Free memory when idle" value={String(settings.idleUnload)} onChange={(v) => update({ idleUnload: toIdle(v) })} options={idleOptions} />
        </SettingsRow>
      )}
      <SettingsRow title="Load at startup" body="These load as soon as Runo starts, so the first song does not wait for them. Anything left off loads the first time you use it. Pick none to keep the card free until you make something.">
        <PreloadPicker value={settings.preload} onChange={(preload) => update({ preload })} />
      </SettingsRow>
    </SettingsSection>
  );
}
