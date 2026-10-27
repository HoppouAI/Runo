import { Settings, timestepsPattern, type DcwMode, type Solver } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { NumberSetting, TextSetting } from "./setting-input";
import { OverrideRow } from "./override-row";
import { ResetButton } from "./reset-button";
import { SettingsNote, SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";

const solverOptions: { value: Solver; label: string; description: string }[] = [
  { value: "euler", label: "Euler", description: "Default, deterministic" },
  { value: "sde", label: "SDE", description: "Adds a little randomness per step" },
  { value: "dpm3m", label: "DPM++ 3M", description: "Higher order, can be cleaner at low steps" },
  { value: "stork4", label: "STORK 4", description: "Experimental fourth order solver" },
];

const dcwOptions: { value: DcwMode; label: string; description: string }[] = [
  { value: "off", label: "Off", description: "Plain sampling" },
  { value: "low", label: "Low band", description: "Corrects the broad shape of the sound, the usual pick" },
  { value: "high", label: "High band", description: "Corrects fine detail and sizzle" },
  { value: "double", label: "Both bands", description: "Separate strengths for broad shape and fine detail" },
  { value: "pix", label: "Whole signal", description: "One correction over everything, no band split" },
];

export function GenerationTab({ settings, update, pending }: TabProps) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });

  const reset = () => {
    const d = Settings.parse({});
    update({ advanced: { ...d.advanced, coverKey: adv.coverKey, coverTempo: adv.coverTempo } });
    toast.success("Reset generation overrides");
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingsNote tone="warning">These override the sliders on the Create page for every new song you make. Leave a row on Auto unless you know what you want.</SettingsNote>

      <SettingsSection title="Sound model" body="Fixed values used for every song instead of the model's own defaults.">
        <OverrideRow
          title="Diffusion steps"
          body="8 for Fast models, 50 for Quality. More is slower."
          value={adv.steps}
          autoVal={0}
          defaultVal={8}
          min={1}
          max={200}
          onChange={(steps) => setAdv({ steps })}
        />
        <OverrideRow
          title="Guidance"
          body="Prompt adherence for Quality models. Ignored by Fast models."
          value={adv.guidance}
          autoVal={0}
          defaultVal={2}
          min={0.5}
          max={15}
          step={0.5}
          onChange={(guidance) => setAdv({ guidance })}
        />
        <OverrideRow
          title="Shift"
          body="Timestep schedule shift. 3 for Fast, 1 for Quality."
          value={adv.shift}
          autoVal={0}
          defaultVal={3}
          min={0.5}
          max={10}
          step={0.5}
          onChange={(shift) => setAdv({ shift })}
        />
        <OverrideRow
          title="Seed"
          body="A specific number reproduces the exact generation with the same prompt and model."
          value={adv.seed}
          autoVal={-1}
          defaultVal={42}
          min={0}
          max={2147483647}
          className="w-32"
          onChange={(seed) => setAdv({ seed: Math.round(seed) })}
        />
        <SettingsRow title="Solver" body="Algorithm used to step through the diffusion process.">
          <Select ariaLabel="Solver" value={adv.solver} onChange={(solver) => setAdv({ solver })} options={solverOptions} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Composer" body="How the language model writes lyrics, structure and the style prompt.">
        <OverrideRow
          title="Temperature"
          body="Higher values make the composer more adventurous with lyrics and structure."
          value={adv.lmTemperature}
          autoVal={0}
          defaultVal={0.85}
          min={0.1}
          max={2}
          step={0.05}
          onChange={(lmTemperature) => setAdv({ lmTemperature })}
        />
        <OverrideRow
          title="Tag guidance"
          body="How strictly the composer follows your style tags."
          value={adv.lmCfg}
          autoVal={0}
          defaultVal={2.5}
          min={0.5}
          max={10}
          step={0.5}
          onChange={(lmCfg) => setAdv({ lmCfg })}
        />
        <ToggleRow
          title="Let the composer rewrite the style prompt"
          body="Expands short prompts into a richer description before generating."
          label="Rewrite style prompt"
          checked={adv.useCotCaption}
          onChange={(useCotCaption) => setAdv({ useCotCaption })}
        />
      </SettingsSection>

      <SettingsSection title="Sampler" body="Finer control over how the sound model steps from noise to audio. These apply to every ACE-Step generation.">
        <SettingsRow title="Drift correction" body="Corrects the slow drift the sampler builds up over the steps, which can clean up muddy or washed out renders.">
          <Select ariaLabel="Drift correction" value={adv.dcwMode} onChange={(dcwMode) => setAdv({ dcwMode })} options={dcwOptions} />
        </SettingsRow>
        {adv.dcwMode !== "off" && (
          <SettingsRow title={adv.dcwMode === "double" ? "Broad shape strength" : "Correction strength"} body="0.1 is a good start. Too high starts to sound hollow.">
            <NumberSetting ariaLabel="Correction strength" min={0} max={1} step={0.01} value={adv.dcwScaler} onCommit={(dcwScaler) => setAdv({ dcwScaler })} />
          </SettingsRow>
        )}
        {adv.dcwMode === "double" && (
          <SettingsRow title="Fine detail strength" body="Strength for the fine detail band.">
            <NumberSetting ariaLabel="Fine detail strength" min={0} max={1} step={0.01} value={adv.dcwHighScaler} onCommit={(dcwHighScaler) => setAdv({ dcwHighScaler })} />
          </SettingsRow>
        )}
        <SettingsRow title="Custom schedule" body="Noise levels to step through, from high to low, separated by commas. Replaces the step count and shift. Leave empty for the normal schedule.">
          <TextSetting
            ariaLabel="Custom schedule"
            maxLength={400}
            placeholder="0.97, 0.76, 0.5, 0.28, 0"
            value={adv.customTimesteps}
            className="w-56"
            onCommit={(customTimesteps) => {
              if (customTimesteps && !timestepsPattern.test(customTimesteps)) return toast.error("Write the schedule as numbers separated by commas");
              setAdv({ customTimesteps });
            }}
          />
        </SettingsRow>
        <OverrideRow
          title="Output level shift"
          body="Adds a small offset to the sound before it is turned into audio. Tiny values only."
          value={adv.latentShift}
          autoVal={0}
          defaultVal={-0.05}
          min={-2}
          max={2}
          step={0.01}
          onChange={(latentShift) => setAdv({ latentShift })}
        />
        <OverrideRow
          title="Output level scale"
          body="Scales the sound before it is turned into audio. Below 1 tames clipping on loud renders."
          value={adv.latentRescale}
          autoVal={1}
          defaultVal={0.9}
          min={0.25}
          max={2}
          step={0.01}
          onChange={(latentRescale) => setAdv({ latentRescale })}
        />
      </SettingsSection>

      <ResetButton
        title="Reset generation overrides?"
        description="This puts every override and sampler setting on this page back to Auto. The cover settings stay."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
