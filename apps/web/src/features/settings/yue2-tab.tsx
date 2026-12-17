import { AudioWaveform, Boxes, Cpu, Ear, ScrollText, Waves } from "lucide-react";
import { Settings, yue2Steps, yue2WriterLabels, Yue2WriterProvider, type Yue2Solver, type Yue2WriterEffort } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { ResetButton } from "./reset-button";
import { SectionSplit, type SplitItem } from "./section-split";
import { SettingsRow, SettingsSection, ToggleRow } from "./settings-section";
import type { TabProps } from "./settings-tabs";
import { DownloadsSection } from "./downloads-section";
import { Yue2Decoders, Yue2Listening, Yue2SongModels } from "./yue2-models";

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

const stepOptions = [
  { value: String(yue2Steps.fast), label: "Fast (16 steps)", description: "Auditioning, about a third quicker" },
  { value: String(yue2Steps.quality), label: "Quality (32 steps)", description: "The model's default, for the keeper" },
];

export function Yue2Tab({ settings, update, pending }: TabProps) {
  const yue2 = settings.yue2;
  const set = (patch: Partial<Settings["yue2"]>) => update({ yue2: { ...yue2, ...patch } });
  const steps = stepOptions.some((o) => o.value === String(yue2.steps)) ? String(yue2.steps) : String(yue2Steps.fast);

  const reset = () => {
    const d = Settings.parse({}).yue2;
    set({ steps: d.steps, solver: d.solver, referenceClip: d.referenceClip, dualGuidance: d.dualGuidance, writer: d.writer, writerProvider: d.writerProvider, writerEffort: d.writerEffort, kvQ8: d.kvQ8, batch: d.batch, parallel: d.parallel });
    toast.success("Reset YuE2 settings");
  };

  const rendering = (
    <SettingsSection title="Rendering" body="Defaults for every YuE2 song. Render Quality on the Create page can still pick the other step count per song.">
      <SettingsRow title="Render quality" body="Flow matching steps for the final audio.">
        <Select ariaLabel="YuE2 render quality" value={steps} onChange={(v) => set({ steps: Number(v) })} options={stepOptions} />
      </SettingsRow>
      <SettingsRow title="Solver" body="How the final audio steps from noise to sound. ER-SDE needs a YuE2 engine new enough to know it, older ones quietly use Midpoint.">
        <Select ariaLabel="YuE2 solver" value={yue2.solver} onChange={(solver) => set({ solver })} options={yue2SolverOptions} />
      </SettingsRow>
      <ToggleRow
        title="Dual guidance"
        body="Guides the music and the lyrics at their own strengths while YuE2 composes, which can make the words come out clearer. On Create, Style Influence becomes two sliders, Music Guidance and Lyrics Guidance. About 20% slower to compose, and each clip keeps a third copy of the music cache, so FTW with two clips needs about 11 GB of video memory for it and will not fit on a 12 GB card. Covers using a reference clip, continuations and instrumentals keep Style Influence."
        label="YuE2 dual guidance"
        checked={yue2.dualGuidance}
        onChange={(dualGuidance) => set({ dualGuidance })}
      />
    </SettingsSection>
  );

  const covers = (
    <SettingsSection title="Covers and scores" body="How YuE2 hears a source song and who writes the score it sings.">
      <ToggleRow
        title="Reference clip"
        body="Plays a chorus of the original to YuE2 before it sings a cover, which is what Audio Influence controls. Turn it off to compare covers made from the score alone, Audio Influence then hides on YuE2 covers and Style Influence uses plain guidance."
        label="YuE2 reference clip"
        checked={yue2.referenceClip}
        onChange={(referenceClip) => set({ referenceClip })}
      />
      <ToggleRow
        title="Score writer"
        body="Lets a chat model write the score YuE2 sings, from the style and lyrics, plus the transcribed scores of the source songs for covers, mashups and continuations. Adds a Score Writer switch to More Options on the Create page. Each song costs one or two calls to the provider below, and if it writes a broken score YuE2 plans the song itself."
        label="YuE2 score writer"
        checked={yue2.writer}
        onChange={(writer) => set({ writer })}
      />
      {yue2.writer && (
        <SettingsRow title="Writer" body="Which connection writes the scores. Set its key and model under Settings, AI.">
          <Select ariaLabel="Score writer provider" value={yue2.writerProvider} onChange={(writerProvider) => set({ writerProvider })} options={writerOptions} />
        </SettingsRow>
      )}
      {yue2.writer && (
        <SettingsRow title="Writer effort" body="How long the writer thinks before it writes. Higher plans the arrangement more carefully but takes longer, low is quickest. Gemini uses its own default.">
          <Select ariaLabel="Score writer effort" value={yue2.writerEffort} onChange={(writerEffort) => set({ writerEffort })} options={effortOptions} />
        </SettingsRow>
      )}
    </SettingsSection>
  );

  const memory = (
    <SettingsSection title="Memory" body="YuE2 keeps its weights in video memory once it has rendered something.">
      <ToggleRow
        title="Run alongside ACE-Step"
        body="YuE2 songs get their own queue and both engines stay loaded, so a long YuE2 song never holds up ACE-Step songs. Needs room for both on the card, about 8 GB on top of ACE-Step. Off, they take turns and each one unloads the other."
        label="Run YuE2 alongside ACE-Step"
        checked={yue2.parallel}
        onChange={(parallel) => set({ parallel })}
      />
      <ToggleRow
        title="Compose clips together"
        body="A YuE2 Create with more than one clip writes all of them at once, then renders them one after another. Two clips finish about 1.4 times faster. Those clips do not stream while they are made. Turn it off if YuE2 runs out of memory on multi clip creates."
        label="Compose YuE2 clips together"
        checked={yue2.batch}
        onChange={(batch) => set({ batch })}
      />
      <ToggleRow title="Compact memory" tag="Restarts YuE2" body="Halves the video memory the composing stage needs for long songs." label="Compact YuE2 memory" checked={yue2.kvQ8} onChange={(kvQ8) => set({ kvQ8 })} />
    </SettingsSection>
  );

  const items: SplitItem[] = [
    { id: "model", label: "Song model", blurb: "Stock, RS-TW or FTW", icon: Boxes, panel: <Yue2SongModels settings={settings} update={update} /> },
    { id: "decoder", label: "Decoder", blurb: "Standard or legacy codec", icon: Waves, panel: <Yue2Decoders settings={settings} update={update} /> },
    { id: "listening", label: "Hearing songs", blurb: "Transcriber and tokenizer", icon: Ear, panel: <Yue2Listening settings={settings} update={update} /> },
    { id: "rendering", label: "Rendering", blurb: "Quality, solver, guidance", icon: AudioWaveform, panel: rendering },
    { id: "covers", label: "Covers and scores", blurb: "Reference clip and writer", icon: ScrollText, panel: covers },
    { id: "memory", label: "Memory", blurb: "Queues and video memory", icon: Cpu, panel: memory },
  ];

  const resetButton = (
    <ResetButton inline title="Reset YuE2 settings?" description="This puts the YuE2 render quality, solver, dual guidance, reference clip, score writer, running alongside ACE-Step, composing clips together and compact memory back to their defaults. The parts you picked stay." onReset={reset} disabled={pending} />
  );

  return (
    <div className="flex flex-col gap-8 lg:min-h-0 lg:flex-1">
      <DownloadsSection />
      <SectionSplit label="YuE2" items={items} footer={resetButton} />
    </div>
  );
}
