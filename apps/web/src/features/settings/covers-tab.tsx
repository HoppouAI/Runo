import { Settings, yue2CotInfo, yue2Steps, type Yue2Cot } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((value) => ({ value, label: yue2CotInfo[value].label, description: yue2CotInfo[value].body }));

const coverV2GuidanceOptions = [
  { value: "0", label: "Off", description: "How Cover V2 always worked" },
  { value: "1.5", label: "1.5", description: "A bit more of your styles, melody holds" },
  { value: "2", label: "2", description: "More style, can start to bend the melody and timing" },
  { value: "3", label: "3", description: "About the same as 2 on the HoppouAI models" },
];

const coverV2BoostOptions = [
  { value: "1", label: "Off", description: "Style words and lyrics count the same" },
  { value: "1.5", label: "1.5", description: "New instruments come in a little" },
  { value: "2", label: "2", description: "A bit more of the new instruments" },
  { value: "3", label: "3", description: "The most tested, style is clearly there" },
  { value: "5", label: "5", description: "Untested, may start to hurt the vocals" },
];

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
    update({ advanced: { ...adv, coverKey: d.advanced.coverKey, coverTempo: d.advanced.coverTempo, coverV2Guidance: d.advanced.coverV2Guidance, coverV2StyleBoost: d.advanced.coverV2StyleBoost }, yue2: { ...yue2, cot: d.yue2.cot, steps: d.yue2.steps } });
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
        <SettingsRow title="Cover V2 guidance" body="Pushes Cover V2 harder toward your styles. Adds a little render time. The Guidance override on the Generation tab does not apply to Cover V2, this does.">
          <Select
            ariaLabel="Cover V2 guidance"
            value={coverV2GuidanceOptions.some((o) => Number(o.value) === adv.coverV2Guidance) ? String(adv.coverV2Guidance) : "0"}
            onChange={(v) => setAdv({ coverV2Guidance: Number(v) })}
            options={coverV2GuidanceOptions}
          />
        </SettingsRow>
        <SettingsRow title="Cover V2 style boost" body="Makes Cover V2 listen to your style words more than to the lyrics, so the new instruments come through over the original's. Does not change render time.">
          <Select
            ariaLabel="Cover V2 style boost"
            value={coverV2BoostOptions.some((o) => Number(o.value) === adv.coverV2StyleBoost) ? String(adv.coverV2StyleBoost) : "1"}
            onChange={(v) => setAdv({ coverV2StyleBoost: Number(v) })}
            options={coverV2BoostOptions}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="YuE2" body="Only used when YuE2 is the picked model. The seed override on the Generation tab applies to it too.">
        <SettingsRow title="Planning" body="What YuE2 writes down before it sings. Covers always use melody only, with the transcribed score.">
          <Select ariaLabel="YuE2 planning" value={yue2.cot} onChange={(cot) => setYue2({ cot })} options={cotOptions} />
        </SettingsRow>
        <SettingsRow title="Render quality" body="Flow matching steps for the final audio. The planning and composing time stays the same.">
          <Select ariaLabel="YuE2 render quality" value={steps} onChange={(v) => setYue2({ steps: Number(v) })} options={stepOptions} />
        </SettingsRow>
      </SettingsSection>

      <ResetButton title="Reset cover and YuE2 settings?" description="This turns both cover switches, Cover V2 guidance, Cover V2 style boost and the YuE2 planning and render quality back to their defaults." onReset={reset} disabled={pending} />
    </div>
  );
}
