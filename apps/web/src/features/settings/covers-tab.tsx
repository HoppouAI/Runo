import { Settings, yue2CotInfo, type Yue2Cot, type Yue2Backbone, type Yue2SliderMode, type Yue2Vae } from "@runo/shared";
import { useYue2Status } from "@/features/engine/use-engine";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { ResetButton } from "./reset-button";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((value) => ({ value, label: yue2CotInfo[value].label, description: yue2CotInfo[value].body }));
const sliderOptions: { value: Yue2SliderMode; label: string; description: string }[] = [
  { value: "full", label: "Full", description: "The sliders as trained, slower to compose" },
  { value: "fast", label: "Fast", description: "Simpler copies, close in sound and much quicker" },
];

export function CoversTab({ settings, update, pending }: TabProps) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  const yue2 = settings.yue2;
  const setYue2 = (patch: Partial<Settings["yue2"]>) => update({ yue2: { ...yue2, ...patch } });
  const installed = useYue2Status().data?.installed;
  const legacyReady = installed?.vaeLegacy ?? false;
  const rsTwReady = installed?.rsTw ?? false;

  const reset = () => {
    const d = Settings.parse({});
    update({ advanced: { ...adv, coverKey: d.advanced.coverKey, coverTempo: d.advanced.coverTempo }, yue2: { ...yue2, cot: d.yue2.cot, referenceClip: d.yue2.referenceClip, sliderMode: d.yue2.sliderMode, vae: d.yue2.vae, backbone: d.yue2.backbone } });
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

      <SettingsSection title="YuE2" body="Only used when YuE2 is the picked model. The seed override on the General tab applies to it too.">
        <SettingsRow title="Planning" body="What YuE2 writes down before it sings. Covers always use melody only, with the transcribed score.">
          <Select ariaLabel="YuE2 planning" value={yue2.cot} onChange={(cot) => setYue2({ cot })} options={cotOptions} />
        </SettingsRow>
        <ToggleRow
          title="Reference clip"
          body="Plays a chorus of the original to YuE2 before it sings a cover, which is what Audio Influence controls. Turn it off to compare covers made from the score alone, Audio Influence then hides on YuE2 covers and Style Influence uses plain guidance."
          label="YuE2 reference clip"
          checked={yue2.referenceClip}
          onChange={(referenceClip) => setYue2({ referenceClip })}
        />
        <SettingsRow title="Sliders" body="Full runs each genre or voice slider the way it was trained, which slows composing (about half speed with one on the local card). Fast uses a simpler copy of each slider that is close in sound and costs much less.">
          <Select ariaLabel="YuE2 slider type" value={yue2.sliderMode} onChange={(sliderMode) => setYue2({ sliderMode })} options={sliderOptions} />
        </SettingsRow>
        <SettingsRow title="Model" body="Stock is m-a-p's YuE2-3B. RS-TW is Ruach Studio's fine-tune of it, retrained on about 1,800 hours of music. Sliders were trained on Stock and may sound off on RS-TW. Switching loads the other model on the next song.">
          <Select
            ariaLabel="YuE2 model"
            value={yue2.backbone}
            onChange={(backbone) => setYue2({ backbone })}
            options={[
              { value: "stock" as Yue2Backbone, label: "Stock", description: "YuE2-3B as released" },
              { value: "rs-tw" as Yue2Backbone, label: "RS-TW 2.0", description: rsTwReady ? "Ruach Studio's Tsunami Wave fine-tune, non-commercial license" : "Not installed on this server", disabled: !rsTwReady },
            ]}
          />
        </SettingsRow>
        <SettingsRow title="Decoder" body="Which VAE turns YuE2's output into audio. Same model either way, the two releases just sound a little different. Switching takes a second on the next song.">
          <Select
            ariaLabel="YuE2 decoder"
            value={yue2.vae}
            onChange={(vae) => setYue2({ vae })}
            options={[
              { value: "standard" as Yue2Vae, label: "Standard", description: "The current YuE2-Vae release" },
              { value: "legacy" as Yue2Vae, label: "Legacy", description: legacyReady ? "The older release the YuE2 benchmarks were scored with" : "Not installed on this server", disabled: !legacyReady },
            ]}
          />
        </SettingsRow>
      </SettingsSection>

      <ResetButton title="Reset cover and YuE2 settings?" description="This turns both cover switches, the YuE2 planning, the reference clip, the slider type, the model and the decoder back to their defaults." onReset={reset} disabled={pending} />
    </div>
  );
}
