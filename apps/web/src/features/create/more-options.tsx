import { Info, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import type { VocalGender } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { TickSlider } from "@/components/ui/tick-slider";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";
import { optionsDirty, useCreateStore } from "./create-store";
import { ResizableCard } from "./resizable-card";

const genders: { value: VocalGender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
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

function DurationRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <Row label="Duration" hint="How long the song should be. Auto lets the composer decide from the lyrics">
      <TickSlider label="Duration" value={value} min={0} max={maxDuration} step={10} ticks={9} onChange={(v) => onChange(v > 0 && v < minDuration ? minDuration : v)} thresholdLabel={durationLabel} />
      <button type="button" onClick={() => onChange(0)} title="Reset to Auto" className="min-w-10 flex-1 text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80">
        {durationLabel(value)}
      </button>
    </Row>
  );
}

function Row({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex min-h-13 items-center gap-2 rounded-xl bg-background-primary px-4 py-2 text-xs text-foreground-primary">
      <div className="flex min-w-31 items-center gap-1">
        <span>{label}</span>
        <span title={hint} className="text-foreground-inactive">
          <Info size={12} strokeWidth={2} />
        </span>
      </div>
      {children}
    </div>
  );
}

function SliderRow({ label, hint, value, onChange, thresholdLabel, defaultValue = 50 }: { label: string; hint: string; value: number; onChange: (v: number) => void; thresholdLabel: (v: number) => string; defaultValue?: number }) {
  return (
    <Row label={label} hint={hint}>
      <TickSlider label={label} value={value} onChange={onChange} thresholdLabel={thresholdLabel} />
      <button type="button" onClick={() => onChange(defaultValue)} title={`Reset to ${defaultValue}%`} className="min-w-10 flex-1 text-right text-xs font-medium text-foreground-primary select-none hover:opacity-80">
        {value}%
      </button>
    </Row>
  );
}

export function MoreOptionsCard() {
  const s = useCreateStore();
  const collapsed = s.collapsed.more;
  const dirty = optionsDirty(s);
  const showAudio = s.audio?.mode === "cover";
  const showDuration = !s.audio;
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
        <Row label="Vocal Gender" hint="Adds male or female vocals to the style prompt">
          <div className="-mr-2 flex flex-1 justify-end gap-0.5">
            {genders.map((g) => (
              <button
                key={g.value}
                type="button"
                aria-pressed={s.vocalGender === g.value}
                onClick={() => s.set({ vocalGender: s.vocalGender === g.value ? "any" : g.value })}
                className={cn(
                  "rounded-lg px-2 py-1 text-xs font-medium text-foreground-tertiary transition-colors hover:text-foreground-primary",
                  s.vocalGender === g.value && "bg-background-fog-thick text-foreground-primary",
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
        </Row>
        <SliderRow label="Weirdness" hint="How adventurous the composer gets with structure and lyrics" value={s.weirdness} onChange={(v) => s.set({ weirdness: v })} thresholdLabel={weirdnessLabel} />
        <SliderRow label="Style Influence" hint="How strictly the sound follows your style prompt" value={s.styleInfluence} onChange={(v) => s.set({ styleInfluence: v })} thresholdLabel={influenceLabel} />
        {showAudio && <SliderRow label="Audio Influence" hint="How much of the source recording survives the cover. Low keeps the song structure and reimagines everything else, high keeps the melody and arrangement and only changes the sound. Quality and Studio models follow the melody best" value={s.audioInfluence} onChange={(v) => s.set({ audioInfluence: v })} thresholdLabel={audioLabel} defaultValue={25} />}
        {showDuration && <DurationRow value={s.duration} onChange={(v) => s.set({ duration: v })} />}
      </div>
    </ResizableCard>
  );
}
