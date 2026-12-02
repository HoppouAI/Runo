import { Settings, timestepsPattern, yue2Steps, yue2WriterLabels, Yue2WriterProvider, type DcwMode, type Yue2WriterEffort, type Solver, type Yue2Solver } from "@runo/shared";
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
  { value: "er_sde", label: "ER-SDE", description: "A small, scheduled bit of fresh noise each step, can sharpen turbo covers" },
  { value: "midpoint", label: "Midpoint", description: "Second order and deterministic, two passes per step so it takes about twice as long" },
];

const dcwOptions: { value: DcwMode; label: string; description: string }[] = [
  { value: "off", label: "Off", description: "Plain sampling" },
  { value: "low", label: "Low band", description: "Corrects the broad shape of the sound, the usual pick" },
  { value: "high", label: "High band", description: "Corrects fine detail and sizzle" },
  { value: "double", label: "Both bands", description: "Separate strengths for broad shape and fine detail" },
  { value: "pix", label: "Whole signal", description: "One correction over everything, no band split" },
];

const yue2SolverOptions: { value: Yue2Solver; label: string; description: string }[] = [
  { value: "midpoint", label: "Midpoint", description: "Default, deterministic, two passes per step" },
  { value: "er_sde", label: "ER-SDE", description: "A bit of fresh noise each step, one pass per step so it renders about twice as fast" },
];

const writerOptions = Yue2WriterProvider.options.map((value) => ({ value, label: yue2WriterLabels[value] }));

const effortOptions: { value: Yue2WriterEffort; label: string; description: string }[] = [
  { value: "low", label: "Low", description: "Quickest, light planning" },
  { value: "medium", label: "Medium", description: "Default, a minute or two for melody edits" },
  { value: "high", label: "High", description: "Most careful, slowest" },
];

const yue2StepOptions = [
  { value: String(yue2Steps.fast), label: "Fast (16 steps)", description: "Auditioning, about a third quicker" },
  { value: String(yue2Steps.quality), label: "Quality (32 steps)", description: "The model's default, for the keeper" },
];

export function GenerationTab({ settings, update, pending }: TabProps) {
  const adv = settings.advanced;
  const setAdv = (patch: Partial<Settings["advanced"]>) => update({ advanced: { ...adv, ...patch } });
  const yue2 = settings.yue2;
  const yue2StepsValue = yue2StepOptions.some((o) => o.value === String(yue2.steps)) ? String(yue2.steps) : String(yue2Steps.fast);

  const reset = () => {
    const d = Settings.parse({});
    update({ advanced: { ...d.advanced, seed: adv.seed, useCotCaption: adv.useCotCaption, coverKey: adv.coverKey, coverTempo: adv.coverTempo }, yue2: { ...yue2, steps: d.yue2.steps, solver: d.yue2.solver, referenceClip: d.yue2.referenceClip, dualGuidance: d.yue2.dualGuidance, musicGuidance: d.yue2.musicGuidance, lyricsGuidance: d.yue2.lyricsGuidance, writer: d.yue2.writer, writerProvider: d.yue2.writerProvider, writerEffort: d.yue2.writerEffort } });
    toast.success("Reset generation overrides");
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingsNote tone="warning">These apply to every new song anyone makes on this server, and only staff can see or change them. They override the sliders on the Create page, so leave a row on Auto unless you know what you want.</SettingsNote>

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

      <SettingsSection title="YuE2" body="Only used when YuE2 is the picked model.">
        <SettingsRow title="Render quality" body="Default flow matching steps for the final audio. Render Quality on the Create page can still pick the other one per song.">
          <Select ariaLabel="YuE2 render quality" value={yue2StepsValue} onChange={(v) => update({ yue2: { ...yue2, steps: Number(v) } })} options={yue2StepOptions} />
        </SettingsRow>
        <SettingsRow title="Solver" body="How the final audio steps from noise to sound. ER-SDE needs a YuE2 engine new enough to know it, older ones quietly use Midpoint.">
          <Select ariaLabel="YuE2 solver" value={yue2.solver} onChange={(solver) => update({ yue2: { ...yue2, solver } })} options={yue2SolverOptions} />
        </SettingsRow>
        <ToggleRow
          title="Reference clip"
          body="Plays a chorus of the original to YuE2 before it sings a cover, which is what Audio Influence controls. Turn it off to compare covers made from the score alone, Audio Influence then hides on YuE2 covers and Style Influence uses plain guidance."
          label="YuE2 reference clip"
          checked={yue2.referenceClip}
          onChange={(referenceClip) => update({ yue2: { ...yue2, referenceClip } })}
        />
        <ToggleRow
          title="Dual guidance"
          body="Guides the music and the lyrics at their own strengths while YuE2 composes, which can make the words come out clearer. About 20% slower to compose, and each clip keeps a third copy of the music cache, so FTW with two clips needs about 11 GB of video memory for it and will not fit on a 12 GB card. Style Influence on Create still nudges the music strength. Covers using a reference clip, continuations and instrumentals keep the normal guidance."
          label="YuE2 dual guidance"
          checked={yue2.dualGuidance}
          onChange={(dualGuidance) => update({ yue2: { ...yue2, dualGuidance } })}
        />
        {yue2.dualGuidance && (
          <SettingsRow title="Music strength" body="How hard it pulls toward the style. 2.4 is what the FTW authors use.">
            <NumberSetting ariaLabel="YuE2 music guidance" min={1} max={5} step={0.1} value={yue2.musicGuidance} onCommit={(musicGuidance) => update({ yue2: { ...yue2, musicGuidance } })} />
          </SettingsRow>
        )}
        {yue2.dualGuidance && (
          <SettingsRow title="Lyrics strength" body="How hard it pulls toward singing the words. 1.6 is what the FTW authors use, higher gives steadier pronunciation.">
            <NumberSetting ariaLabel="YuE2 lyrics guidance" min={1} max={5} step={0.1} value={yue2.lyricsGuidance} onCommit={(lyricsGuidance) => update({ yue2: { ...yue2, lyricsGuidance } })} />
          </SettingsRow>
        )}
        <ToggleRow
          title="Score writer"
          body="Lets a chat model write the score YuE2 sings, from the style and lyrics, plus the transcribed scores of the source songs for covers, mashups and continuations. Adds a Score Writer switch to More Options on the Create page. Each song costs one or two calls to the provider below, and if it writes a broken score YuE2 plans the song itself."
          label="YuE2 score writer"
          checked={yue2.writer}
          onChange={(writer) => update({ yue2: { ...yue2, writer } })}
        />
        {yue2.writer && (
          <SettingsRow title="Writer" body="Which connection writes the scores. Set its key and model under Settings, Connections.">
            <Select ariaLabel="Score writer provider" value={yue2.writerProvider} onChange={(writerProvider) => update({ yue2: { ...yue2, writerProvider } })} options={writerOptions} />
          </SettingsRow>
        )}
        {yue2.writer && (
          <SettingsRow title="Writer effort" body="How long the writer thinks before it writes. Higher plans the arrangement more carefully but takes longer, low is quickest. Gemini uses its own default.">
            <Select ariaLabel="Score writer effort" value={yue2.writerEffort} onChange={(writerEffort) => update({ yue2: { ...yue2, writerEffort } })} options={effortOptions} />
          </SettingsRow>
        )}
      </SettingsSection>

      <ResetButton
        title="Reset generation overrides?"
        description="This puts every override and sampler setting on this page back to Auto for everyone, and the YuE2 render quality, solver, slider type, reference clip and score writer back to their defaults."
        onReset={reset}
        disabled={pending}
      />
    </div>
  );
}
