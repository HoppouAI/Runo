import { fastStudioSteps, Settings, timestepsPattern, yue2CotInfo, yue2Steps, type DcwMode, type Solver, type Yue2Cot } from "@opensuno/shared";
import { AlertTriangle } from "lucide-react";
import { Select } from "@/components/ui/select";
import { Switch, SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { NumberSetting, TextSetting } from "./setting-input";
import { SettingsRow, SettingsSection } from "./settings-section";
import { ResetButton } from "./reset-button";
import { useIsStaff } from "@/features/auth/use-auth";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void; pending: boolean };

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

const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((value) => ({ value, label: yue2CotInfo[value].label, description: yue2CotInfo[value].body }));

const yue2StepOptions = [
  { value: String(yue2Steps.fast), label: "Fast (16 steps)", description: "Auditioning, about a third quicker" },
  { value: String(yue2Steps.quality), label: "Quality (32 steps)", description: "The model's default, for the keeper" },
];

function OverrideRow({
  title,
  body,
  value,
  autoVal = 0,
  defaultVal,
  min,
  max,
  step,
  onChange,
  className,
}: {
  title: string;
  body: string;
  value: number;
  autoVal?: number;
  defaultVal: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  className?: string;
}) {
  const isAuto = value === autoVal;

  const onToggleAuto = (auto: boolean) => {
    if (auto) onChange(autoVal);
    else onChange(defaultVal);
  };

  return (
    <SettingsRow title={title} body={body}>
      <div className="flex items-center gap-3">
        {!isAuto && (
          <NumberSetting
            ariaLabel={title}
            min={min}
            max={max}
            step={step}
            value={value}
            onCommit={onChange}
            className={className}
          />
        )}
        <label className="flex cursor-pointer items-center gap-2 select-none">
          <span className="text-xs font-medium text-foreground-tertiary">Auto</span>
          <Switch checked={isAuto} onChange={onToggleAuto} label={`Auto ${title}`} />
        </label>
      </div>
    </SettingsRow>
  );
}

export function AdvancedTab({ settings, update, pending }: Props) {
  const staff = useIsStaff();
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  const yue2 = settings.yue2;
  const setYue2 = (patch: Partial<Settings["yue2"]>) => update({ yue2: { ...yue2, ...patch } });
  const stepValue = yue2StepOptions.some((o) => o.value === String(yue2.steps)) ? String(yue2.steps) : String(yue2Steps.fast);

  const reset = () => {
    const d = Settings.parse({});
    update({ advanced: d.advanced, yue2: d.yue2 });
    toast.success("Reset advanced overrides");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-3 rounded-xl border border-accent-warning/20 bg-accent-warning/10 p-3.5 text-xs text-foreground-secondary">
        <AlertTriangle size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-accent-warning" />
        <span>These override the sliders on the Create page for every new song. Leave a row on Auto unless you know what you want.</span>
      </div>

      <SettingsSection title="Overrides" body="Fixed values applied to every generation.">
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
        <OverrideRow
          title="Composer temperature"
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
          title="Composer guidance"
          body="How strictly the composer follows your style tags."
          value={adv.lmCfg}
          autoVal={0}
          defaultVal={2.5}
          min={0.5}
          max={10}
          step={0.5}
          onChange={(lmCfg) => setAdv({ lmCfg })}
        />
        <SettingsRow title="Solver" body="Algorithm used to step through the diffusion process.">
          <Select ariaLabel="Solver" value={adv.solver} onChange={(solver) => setAdv({ solver })} options={solverOptions} />
        </SettingsRow>
        <SwitchRow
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

      <SettingsSection title="Experimental" body="Covers already follow the tempo and key of the original audio. These also tell the model the original's detected values, which can help or hurt depending on how accurate they are.">
        <SwitchRow
          title="Send the original's key to covers"
          body="Passes the detected key, shifted if you change the pitch. A wrong detected key can pull the ending off key."
          label="Send key to covers"
          checked={adv.coverKey}
          onChange={(coverKey) => setAdv({ coverKey })}
        />
        <SwitchRow
          title="Send the original's tempo to covers"
          body="Passes the detected BPM and time signature, scaled if you change the tempo."
          label="Send tempo to covers"
          checked={adv.coverTempo}
          onChange={(coverTempo) => setAdv({ coverTempo })}
        />
        {staff && (
          <SwitchRow
            title="16 step Studio"
            body={`Runs Studio and XL Studio at ${fastStudioSteps} steps instead of 50 for everyone on this server. Much faster, may sound rougher. The Diffusion steps override above still wins.`}
            label="16 step Studio"
            checked={settings.fastStudio}
            onChange={(fastStudio) => update({ fastStudio })}
          />
        )}
      </SettingsSection>

      <SettingsSection title="YuE2" body="Only used when YuE2 is the picked model. The seed override above applies to it too.">
        <SettingsRow title="Planning" body="What YuE2 writes down before it sings. Covers always use melody only, with the transcribed score.">
          <Select ariaLabel="YuE2 planning" value={yue2.cot} onChange={(cot) => setYue2({ cot })} options={cotOptions} />
        </SettingsRow>
        <SettingsRow title="Render quality" body="Flow matching steps for the final audio. The planning and composing time stays the same.">
          <Select ariaLabel="YuE2 render quality" value={stepValue} onChange={(v) => setYue2({ steps: Number(v) })} options={yue2StepOptions} />
        </SettingsRow>
        {staff && (
          <SwitchRow
            title="Compact memory"
            body="Halves the video memory the composing stage needs for long songs. Restarts YuE2 when changed."
            label="Compact YuE2 memory"
            checked={yue2.kvQ8}
            onChange={(kvQ8) => setYue2({ kvQ8 })}
          />
        )}
      </SettingsSection>

      <ResetButton
        title="Reset advanced overrides?"
        description="This resets all engine overrides and custom sliders back to auto."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
