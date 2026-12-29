import { ArrowDown, ArrowUp, Equal, Minus, Plus } from "lucide-react";
import { voicePitchMax, voicePitchText, type VoiceModel, type VoiceSettings } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TickSlider } from "@/components/ui/tick-slider";
import { cn } from "@/lib/cn";
import { Row, SeedRow, SliderRow } from "@/features/create/option-rows";

type Change = (patch: Partial<VoiceSettings>) => void;

const octaves = [
  { value: -12, label: "Octave Down", icon: ArrowDown },
  { value: 0, label: "Same Key", icon: Equal },
  { value: 12, label: "Octave Up", icon: ArrowUp },
];

const limit = (v: number) => Math.min(voicePitchMax, Math.max(-voicePitchMax, v));

export function PitchCard({ pitch, onChange, fine, className }: { pitch: number; onChange: (pitch: number) => void; fine: boolean; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm", className)}>
      <div className="flex items-center justify-between gap-2">
        <span>Pitch</span>
        <span className="text-xs tabular-nums text-foreground-tertiary">{voicePitchText(pitch)}</span>
      </div>
      <div role="radiogroup" aria-label="Pitch" className="grid grid-cols-3 gap-2">
        {octaves.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={pitch === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus/60",
              pitch === o.value ? "border-accent-brand bg-accent-brand/10 text-foreground-primary" : "border-border-primary text-foreground-tertiary hover:bg-background-glass-thin hover:text-foreground-primary",
            )}
          >
            <o.icon size={16} strokeWidth={2} />
            {o.label}
          </button>
        ))}
      </div>
      {fine && (
        <div className="flex items-center gap-3">
          <Button variant="tertiary" size="icon-xs" aria-label="One semitone down" disabled={pitch <= -voicePitchMax} onClick={() => onChange(limit(pitch - 1))}>
            <Minus size={14} strokeWidth={2} />
          </Button>
          <TickSlider label="Pitch in semitones" value={pitch} min={-voicePitchMax} max={voicePitchMax} ticks={9} onChange={onChange} thresholdLabel={voicePitchText} />
          <Button variant="tertiary" size="icon-xs" aria-label="One semitone up" disabled={pitch >= voicePitchMax} onClick={() => onChange(limit(pitch + 1))}>
            <Plus size={14} strokeWidth={2} />
          </Button>
        </div>
      )}
      <p className="text-xs text-foreground-tertiary">Go up an octave to put a low singer into a high voice, down for the other way around. Leave it when both sing in the same range.</p>
    </section>
  );
}

function matchLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 40) return "Light";
  if (v < 70) return "Moderate";
  if (v < 90) return "Strong";
  return "Full";
}

function protectLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 25) return "Light";
  if (v < 60) return "Normal";
  return "Strong";
}

function loudnessLabel(v: number) {
  if (v === 0) return "Off";
  if (v < 40) return "A little";
  if (v < 90) return "Mostly";
  return "Same as yours";
}

function breathLabel(v: number) {
  if (v === 0) return "No breath";
  if (v < 80) return "Softer";
  if (v <= 120) return "Natural";
  if (v < 160) return "Airy";
  return "Very airy";
}

export function VoiceKnobs({ settings, onChange, voice }: { settings: VoiceSettings; onChange: Change; voice: VoiceModel | null }) {
  const unindexed = !!voice && !voice.indexed;
  const rvc = voice?.kind === "rvc";
  return (
    <>
      {voice && voice.speakers.length > 1 && (
        <Row label="Singer" hint="This voice was trained with more than one singer in it">
          <div className="flex flex-1 justify-end">
            <Select ariaLabel="Singer" size="sm" variant="standard" value={String(Math.min(settings.speaker, voice.speakers.length - 1))} onChange={(v) => onChange({ speaker: Number(v) })} options={voice.speakers.map((name, i) => ({ value: String(i), label: name }))} />
          </div>
        </Row>
      )}
      {unindexed ? (
        <Row label="Index Rate" hint="Pulls the way words are said toward the voice's own recordings">
          <span className="flex-1 text-right text-foreground-tertiary">{rvc ? "Uploaded without an .index" : "This voice has no index"}</span>
        </Row>
      ) : rvc ? (
        <SliderRow label="Index Rate" hint="How much of the voice's .index to use, the same as in RVC. Pulls the way words are said toward its own recordings, too high can blur words" value={settings.rvcIndex} defaultValue={75} onChange={(rvcIndex) => onChange({ rvcIndex })} thresholdLabel={matchLabel} />
      ) : (
        <SliderRow label="Index Rate" hint="How much of the voice's index to use, the same as index rate in HSVC. Pulls the way words are said toward its own recordings, too high can blur words" value={settings.index} defaultValue={0} onChange={(index) => onChange({ index })} thresholdLabel={matchLabel} />
      )}
      {rvc ? (
        <>
          {!unindexed && <SliderRow label="Protect" hint="Keeps the index away from breaths and sounds like s and t, so they stay clear. 34% is 0.33 in RVC" value={settings.protect} defaultValue={34} onChange={(protect) => onChange({ protect })} thresholdLabel={protectLabel} />}
          <SliderRow label="Match Volume" hint="Makes the new voice get louder and quieter where the original does. Off keeps how the voice sings by itself" value={settings.loudness} defaultValue={0} onChange={(loudness) => onChange({ loudness })} thresholdLabel={loudnessLabel} />
        </>
      ) : (
        <SliderRow label="Breath" hint="How loud the breathy, noisy part of the voice is. 100% is how it was trained" value={settings.breath} defaultValue={100} max={200} onChange={(breath) => onChange({ breath })} thresholdLabel={breathLabel} />
      )}
      <SeedRow value={settings.seed} onChange={(seed) => onChange({ seed })} hint="The same number gives the same result with the same settings. Leave it empty for a new one every time" />
    </>
  );
}

export function SwitchKnob({ label, hint, checked, onChange, missing = "" }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void; missing?: string }) {
  return (
    <Row label={label} hint={missing || hint}>
      <span className="min-w-0 flex-1 truncate text-right text-foreground-tertiary">{missing}</span>
      <Switch size="sm" label={label} checked={checked && !missing} disabled={!!missing} onChange={onChange} />
    </Row>
  );
}
