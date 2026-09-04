import type { Settings } from "@opensuno/shared";
import { Select } from "@/components/ui/select";
import { SwitchRow } from "@/components/ui/switch";
import { SettingsSection, SettingsRow } from "./settings-section";
import { NumberSetting, TextSetting } from "./setting-input";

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
          <TextSetting ariaLabel="Lyrics language" maxLength={8} placeholder="auto" value={settings.vocalLanguage} normalize={(v) => v.trim().toLowerCase()} onCommit={(vocalLanguage) => update({ vocalLanguage })} />
        </SettingsRow>
        <SettingsRow title="Extend length" body="Seconds added when you extend a song, 5 to 300.">
          <NumberSetting ariaLabel="Extend length in seconds" min={5} max={300} value={settings.extendSeconds} onCommit={(extendSeconds) => update({ extendSeconds })} />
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

      <SettingsSection title="Uploads" body="What happens when you add your own audio.">
        <SettingsRow title="Gemini API key" body="Transcribes the lyrics of uploaded songs with Gemini instead of the built in engine, which is a lot more accurate. Leave empty to keep using the engine. The key stays on this computer.">
          <TextSetting ariaLabel="Gemini API key" type="password" maxLength={200} placeholder="Not set" className="w-56 text-left" value={settings.geminiApiKey} onCommit={(geminiApiKey) => update({ geminiApiKey })} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Advanced" body="Raw engine controls. Zero means let the model decide. These override the sliders on the Create page.">
        <SettingsRow title="Diffusion steps" body="8 for Fast models, 50 for Quality. More is slower.">
          <NumberSetting ariaLabel="Diffusion steps" min={0} max={200} value={adv.steps} onCommit={(steps) => setAdv({ steps })} />
        </SettingsRow>
        <SettingsRow title="Guidance" body="Prompt adherence for Quality models. Ignored by Fast models.">
          <NumberSetting ariaLabel="Guidance" min={0} max={15} step={0.5} value={adv.guidance} onCommit={(guidance) => setAdv({ guidance })} />
        </SettingsRow>
        <SettingsRow title="Shift" body="Timestep schedule shift. 3 for Fast, 1 for Quality.">
          <NumberSetting ariaLabel="Shift" min={0} max={10} step={0.5} value={adv.shift} onCommit={(shift) => setAdv({ shift })} />
        </SettingsRow>
        <SettingsRow title="Solver">
          <Select ariaLabel="Solver" value={adv.solver} onChange={(v) => setAdv({ solver: v })} options={solverOptions} />
        </SettingsRow>
        <SettingsRow title="Seed" body="Minus one picks a random seed for every song.">
          <NumberSetting ariaLabel="Seed" min={-1} max={2147483647} className="w-32" value={adv.seed} onCommit={(seed) => setAdv({ seed: Math.round(seed) })} />
        </SettingsRow>
        <SettingsRow title="Composer temperature" body="Overrides the Weirdness slider when not zero.">
          <NumberSetting ariaLabel="Composer temperature" min={0} max={2} step={0.05} value={adv.lmTemperature} onCommit={(lmTemperature) => setAdv({ lmTemperature })} />
        </SettingsRow>
        <SettingsRow title="Composer guidance" body="Overrides the Style Influence slider when not zero.">
          <NumberSetting ariaLabel="Composer guidance" min={0} max={10} step={0.5} value={adv.lmCfg} onCommit={(lmCfg) => setAdv({ lmCfg })} />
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
