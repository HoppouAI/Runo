import type { Settings } from "@opensuno/shared";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { SwitchRow } from "@/components/ui/switch";
import { SettingsSection, SettingsRow } from "./settings-section";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

const solverOptions = [
  { value: "euler" as const, label: "Euler", description: "Default, deterministic" },
  { value: "sde" as const, label: "SDE", description: "Adds a little randomness per step" },
  { value: "dpm3m" as const, label: "DPM++ 3M", description: "Higher order, can be cleaner at low steps" },
  { value: "stork4" as const, label: "STORK 4", description: "Experimental fourth order solver" },
];

export function GenerationSettings({ settings, update }: Props) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  return (
    <>
      <SettingsSection title="Creating" body="Defaults for the Create page.">
        <SettingsRow title="Songs per Create" body="How many variations each Create click makes.">
          <Select
            ariaLabel="Songs per create"
            value={String(settings.clipsPerCreate) as "1" | "2" | "3" | "4"}
            onChange={(v) => update({ clipsPerCreate: Number(v) })}
            options={["1", "2", "3", "4"].map((n) => ({ value: n as "1" | "2" | "3" | "4", label: n }))}
          />
        </SettingsRow>
        <SettingsRow title="Lyrics language" body="Used when the composer writes the lyrics for you. Two letter code like en, es, ja. Leave empty to let the composer pick.">
          <Input className="w-24 text-right" maxLength={8} value={settings.vocalLanguage} onChange={(e) => update({ vocalLanguage: e.target.value.trim().toLowerCase() })} />
        </SettingsRow>
        <SettingsRow title="Extend length" body="Seconds added when you extend a song.">
          <Input type="number" min={5} max={300} className="w-24 text-right" value={settings.extendSeconds} onChange={(e) => update({ extendSeconds: Number(e.target.value) || 60 })} />
        </SettingsRow>
        <SettingsRow title="MP3 quality" body="Bitrate for the playback files. Downloads can also be WAV.">
          <Select
            ariaLabel="MP3 bitrate"
            value={String(settings.mp3Bitrate) as "128" | "192" | "256" | "320"}
            onChange={(v) => update({ mp3Bitrate: Number(v) })}
            options={["128", "192", "256", "320"].map((n) => ({ value: n as "128" | "192" | "256" | "320", label: `${n} kbps` }))}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Advanced" body="Raw engine controls. Zero means let the model decide. These override the sliders on the Create page.">
        <SettingsRow title="Diffusion steps" body="8 for Fast models, 50 for Quality. More is slower.">
          <Input type="number" min={0} max={200} className="w-24 text-right" value={adv.steps} onChange={(e) => setAdv({ steps: Number(e.target.value) || 0 })} />
        </SettingsRow>
        <SettingsRow title="Guidance" body="Prompt adherence for Quality models. Ignored by Fast models.">
          <Input type="number" min={0} max={15} step={0.5} className="w-24 text-right" value={adv.guidance} onChange={(e) => setAdv({ guidance: Number(e.target.value) || 0 })} />
        </SettingsRow>
        <SettingsRow title="Shift" body="Timestep schedule shift. 3 for Fast, 1 for Quality.">
          <Input type="number" min={0} max={10} step={0.5} className="w-24 text-right" value={adv.shift} onChange={(e) => setAdv({ shift: Number(e.target.value) || 0 })} />
        </SettingsRow>
        <SettingsRow title="Solver">
          <Select ariaLabel="Solver" value={adv.solver} onChange={(v) => setAdv({ solver: v })} options={solverOptions} />
        </SettingsRow>
        <SettingsRow title="Seed" body="Minus one picks a random seed for every song.">
          <Input type="number" className="w-32 text-right" value={adv.seed} onChange={(e) => setAdv({ seed: Number(e.target.value) || -1 })} />
        </SettingsRow>
        <SettingsRow title="Composer temperature" body="Overrides the Weirdness slider when not zero.">
          <Input type="number" min={0} max={2} step={0.05} className="w-24 text-right" value={adv.lmTemperature} onChange={(e) => setAdv({ lmTemperature: Number(e.target.value) || 0 })} />
        </SettingsRow>
        <SettingsRow title="Composer guidance" body="Overrides the Style Influence slider when not zero.">
          <Input type="number" min={0} max={10} step={0.5} className="w-24 text-right" value={adv.lmCfg} onChange={(e) => setAdv({ lmCfg: Number(e.target.value) || 0 })} />
        </SettingsRow>
        <SwitchRow
          title="Let the composer rewrite the style prompt"
          body="Expands short prompts into a richer description before generating."
          label="Rewrite style prompt"
          checked={adv.useCotCaption}
          onChange={(v) => setAdv({ useCotCaption: v })}
        />
      </SettingsSection>
    </>
  );
}
