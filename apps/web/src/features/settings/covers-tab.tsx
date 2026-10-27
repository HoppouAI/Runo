import { Settings, yue2CotInfo, yue2Steps, type Yue2Cot } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((value) => ({ value, label: yue2CotInfo[value].label, description: yue2CotInfo[value].body }));

const stepOptions = [
  { value: String(yue2Steps.fast), label: "Fast (16 steps)", description: "Auditioning, about a third quicker" },
  { value: String(yue2Steps.quality), label: "Quality (32 steps)", description: "The model's default, for the keeper" },
];

export function CoversTab({ settings, update, pending }: TabProps) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  const yue2 = settings.yue2;
  const setYue2 = (patch: Partial<Settings["yue2"]>) => update({ yue2: { ...yue2, ...patch } });
  const steps = stepOptions.some((o) => o.value === String(yue2.steps)) ? String(yue2.steps) : String(yue2Steps.fast);

  const reset = () => {
    const d = Settings.parse({});
    update({ advanced: { ...adv, coverKey: d.advanced.coverKey, coverTempo: d.advanced.coverTempo }, yue2: { ...yue2, cot: d.yue2.cot, steps: d.yue2.steps } });
    toast.success("Reset cover and YuE2 settings");
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title="Covers" body="Covers already follow the tempo and key of the original audio. These also tell the model the original's detected values, which can help or hurt depending on how accurate they are.">
        <ToggleRow
          title="Send the original's key"
          body="Passes the detected key, shifted if you change the pitch. A wrong detected key can pull the ending off key."
          label="Send key to covers"
          checked={adv.coverKey}
          onChange={(coverKey) => setAdv({ coverKey })}
        />
        <ToggleRow
          title="Send the original's tempo"
          body="Passes the detected BPM and time signature, scaled if you change the tempo."
          label="Send tempo to covers"
          checked={adv.coverTempo}
          onChange={(coverTempo) => setAdv({ coverTempo })}
        />
      </SettingsSection>

      <SettingsSection title="YuE2" body="Only used when YuE2 is the picked model. The seed override on the Generation tab applies to it too.">
        <SettingsRow title="Planning" body="What YuE2 writes down before it sings. Covers always use melody only, with the transcribed score.">
          <Select ariaLabel="YuE2 planning" value={yue2.cot} onChange={(cot) => setYue2({ cot })} options={cotOptions} />
        </SettingsRow>
        <SettingsRow title="Render quality" body="Flow matching steps for the final audio. The planning and composing time stays the same.">
          <Select ariaLabel="YuE2 render quality" value={steps} onChange={(v) => setYue2({ steps: Number(v) })} options={stepOptions} />
        </SettingsRow>
      </SettingsSection>

      <ResetButton title="Reset cover and YuE2 settings?" description="This turns both cover switches and the YuE2 planning and render quality back to their defaults." onReset={reset} disabled={pending} />
    </div>
  );
}
