import { yue2CotInfo, type Settings, type Yue2Cot } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";

const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((value) => ({ value, label: yue2CotInfo[value].label, description: yue2CotInfo[value].body }));

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

export function CoverSections({ settings, update }: Props) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  const yue2 = settings.yue2;

  return (
    <>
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

      <SettingsSection title="Song planning" body="Only used on YuE2 songs. The seed under Creating applies to it too.">
        <SettingsRow title="Planning" body="What YuE2 writes down before it sings. Covers always use melody only, with the transcribed score.">
          <Select ariaLabel="YuE2 planning" value={yue2.cot} onChange={(cot) => update({ yue2: { ...yue2, cot } })} options={cotOptions} />
        </SettingsRow>
      </SettingsSection>
    </>
  );
}
