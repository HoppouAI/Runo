import { RotateCcw } from "lucide-react";
import { yue2CotInfo, yue2Steps, type SamplePlacement, type VocalGender, type Yue2Cot } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { TickSlider } from "@/components/ui/tick-slider";
import { formatDuration } from "@/lib/format";
import { LoraBlockedRow, LoraRows } from "@/features/loras/lora-rows";
import { useModelEngine, useSettings } from "@/features/setup/use-setup";
import { optionsDirty, useCreateStore } from "./create-store";
import { EditableValue } from "./editable-value";
import { ChoiceRow, Row, SeedRow, SliderRow } from "./option-rows";
import { CoverSliderRows, CoverToggleRows } from "./cover-options";
import { ResizableCard } from "./resizable-card";

const genders: { value: VocalGender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

const sampleUses: { value: SamplePlacement; label: string }[] = [
  { value: "loop", label: "Chop" },
  { value: "intro", label: "As-is" },
];

const clipOptions = [1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }));
const cotOptions = (Object.keys(yue2CotInfo) as Yue2Cot[]).map((c) => ({ value: c, label: yue2CotInfo[c].short }));
const renderOptions = [
  { value: yue2Steps.fast, label: "Fast" },
  { value: yue2Steps.quality, label: "Quality" },
];

function weirdnessLabel(v: number) {
  if (v < 20) return "Very predictable";
  if (v < 40) return "Safe";
  if (v < 60) return "Expected results";
  if (v < 80) return "Experimental";
  return "Chaotic";
}

function influenceLabel(v: number) {
  if (v < 20) return "Loose";
  if (v < 40) return "Light";
  if (v < 60) return "Moderate";
  if (v < 80) return "Strong";
  return "Strict";
}

function audioLabel(v: number) {
  if (v < 20) return "Reimagined";
  if (v < 40) return "Loose cover";
  if (v < 60) return "Balanced";
  if (v < 80) return "Faithful";
  return "Close to the original";
}

const minDuration = 30;
const maxDuration = 480;

function durationLabel(v: number) {
  return v === 0 ? "Auto" : formatDuration(v);
}

function parseClock(text: string) {
  const m = /^\s*(?:(\d+):)?(\d*(?:\.\d+)?)\s*$/.exec(text);
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2] || 0);
}

function DurationRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <Row label="Duration" hint="How long the song should be. Auto lets the composer decide from the lyrics" onReset={value === 0 ? undefined : () => onChange(0)}>
      <TickSlider label="Duration" value={value} min={0} max={maxDuration} step={10} ticks={9} onChange={(v) => onChange(v > 0 && v < minDuration ? minDuration : v)} thresholdLabel={durationLabel} />
      <EditableValue
        label="Duration"
        value={value}
        draft={value > 0 ? formatDuration(value) : ""}
        parse={parseClock}
        onCommit={(v) => onChange(v > 0 && v < minDuration ? minDuration : v)}
        onClear={() => onChange(0)}
        text={durationLabel(value)}
        suffix=""
        clamp={(v) => Math.min(maxDuration, Math.max(0, Math.round(v)))}
        title="Double click to type a length like 3:30, leave the box empty for Auto"
      />
    </Row>
  );
}

export function MoreOptionsCard() {
  const s = useCreateStore();
  const settings = useSettings().data;
  const yue2 = useModelEngine() === "yue2";
  const collapsed = s.collapsed.more;
  const dirty = optionsDirty(s);
  const showAudio = (s.audio?.mode === "cover" || s.audio?.mode === "cover-v2") && !yue2;
  const coverV2 = s.audio?.mode === "cover-v2";
  const sampling = s.audio?.mode === "sample" && !yue2;
  const sampleLoop = sampling && (s.audio?.placement ?? "loop") === "loop";
  const showDuration = (!s.audio || s.audio.mode === "sample") && !yue2;
  const showPlanning = yue2 && !s.audio;
  const clips = s.clips ?? settings?.clipsPerCreate ?? 2;
  const cot = s.yue2Cot ?? settings?.yue2.cot ?? "full";
  const steps = s.yue2Steps ?? settings?.yue2.steps ?? yue2Steps.fast;
  return (
    <ResizableCard
      title="More Options"
      collapsed={collapsed}
      onToggle={() => s.toggleCard("more")}
      actions={
        <Button variant="tertiary" size="icon-sm" aria-label="Reset All" disabled={!dirty} onClick={s.resetOptions}>
          <RotateCcw size={16} strokeWidth={1.75} />
        </Button>
      }
    >
      <div className="flex flex-col gap-3 px-3 pb-3">
        <SliderRow label="Weirdness" hint={yue2 ? "How freely YuE2 performs the score. Middle is the model's own setting" : "How adventurous the composer gets with structure and lyrics"} value={s.weirdness} onChange={(v) => s.set({ weirdness: v })} thresholdLabel={weirdnessLabel} />
        <SliderRow label="Style Influence" hint={yue2 ? "Above the middle turns on text guidance for YuE2, which follows the style prompt harder and takes about twice as long to compose" : coverV2 ? "How hard Cover V2 pushes the song toward your style. The top end can start dropping a few words" : "How strictly the sound follows your style prompt"} value={s.styleInfluence} onChange={(v) => s.set({ styleInfluence: v })} thresholdLabel={influenceLabel} />
        {showAudio && !coverV2 && <SliderRow label="Audio Influence" hint="How much of the source recording survives the cover. Low keeps the song structure and reimagines everything else, high keeps the melody and arrangement and only changes the sound. Quality and Studio models follow the melody best" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={25} />}
        {sampling && s.audio && <ChoiceRow label="Sample Use" hint="Chop loops the slice through the whole new song and flips it into your styles. As-is opens the new song with the slice untouched and writes the rest fresh" value={s.audio.placement ?? "loop"} options={sampleUses} onChange={(v) => s.audio && s.set({ audio: { ...s.audio, placement: v } })} />}
        {sampleLoop && <SliderRow label="Audio Influence" hint="How much of the looped sample survives in the new song. Low only borrows its groove and structure, high keeps it close to the original sound" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={60} />}
        {showAudio && <CoverSliderRows />}
        {showDuration && <DurationRow value={s.duration} onChange={(v) => s.set({ duration: v })} />}
        <ChoiceRow label="Vocal Gender" hint="Adds male or female vocals to the style prompt" value={s.vocalGender} options={genders} onChange={(v) => s.set({ vocalGender: s.vocalGender === v ? "any" : v })} />
        {showAudio && <CoverToggleRows />}
        {showPlanning && <ChoiceRow label="Planning" hint="What YuE2 writes down before it sings. Full score (melody and chords) is the most coherent, Melody plans just the vocal line, None goes straight to audio, fastest and loosest. Covers always plan from the transcribed melody" value={cot} options={cotOptions} onChange={(v) => s.set({ yue2Cot: v })} />}
        {yue2 && <ChoiceRow label="Render Quality" hint={`Fast renders in ${yue2Steps.fast} steps, good for auditioning. Quality is ${yue2Steps.quality}, the model's default. Composing takes the same time either way`} value={steps} options={renderOptions} onChange={(v) => s.set({ yue2Steps: v })} />}
        <ChoiceRow label="Songs" hint="How many versions each Create makes. The default lives under Settings, General" value={clips} options={clipOptions} onChange={(v) => s.set({ clips: v })} />
        <SeedRow value={s.seed} onChange={(v) => s.set({ seed: v })} />
        {yue2 && <LoraBlockedRow />}
        {yue2 ? <p className="px-1 text-xs text-foreground-tertiary">YuE2 decides the length from the lyrics and has no LoRA or voice input. Pick an ACE-Step model for those.</p> : <LoraRows />}
      </div>
    </ResizableCard>
  );
}
