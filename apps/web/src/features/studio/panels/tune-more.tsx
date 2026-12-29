import type { ReactNode } from "react";
import type { StudioTrack, StudioTune } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { Knob, LineSlider } from "../controls";
import { tuneStyle } from "../engine/tune-styles";
import { useStudio } from "../studio-store";
import { LabeledSwitch } from "../transport";
import { TypeIn } from "../type-in";
import { editTune, TuneDial } from "./tune-dial";

const algorithms = [
  { value: "clean", label: "Clean", description: "The clear, modern tuned sound you hear on most records." },
  { value: "natural", label: "Natural", description: "Keeps the size of your voice, so big shifts and harmonies sound like a person." },
  { value: "live", label: "Live", description: "Almost no delay, for hearing yourself while you sing. A little less exact." },
] as const;

const ranges = [
  { value: "any", label: "Any voice" },
  { value: "soprano", label: "Soprano" },
  { value: "alto", label: "Alto or tenor" },
  { value: "low", label: "Low male" },
  { value: "instrument", label: "Instrument" },
  { value: "bass", label: "Bass instrument" },
] as const;

const waves = [
  { value: "none", label: "No added vibrato" },
  { value: "sine", label: "Smooth" },
  { value: "triangle", label: "Triangle" },
  { value: "saw", label: "Saw" },
  { value: "square", label: "Square" },
] as const;

const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (v: number) => `${v.toFixed(2)} s`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-17 shrink-0 text-foreground-secondary">{label}</span>
      {children}
    </div>
  );
}

function Column({ title, className, children }: { title: string; className: string; children: ReactNode }) {
  return (
    <div className={`flex shrink-0 flex-col gap-2 px-3 py-2 ${className}`}>
      <span className="text-[13px] font-semibold">{title}</span>
      {children}
    </div>
  );
}

type Plain = "onset" | "rise" | "vary" | "swell" | "open";

function PlainDial({ track, knob, label, hint, max, reset, format, disabled }: { track: StudioTrack; knob: Plain; label: string; hint: string; max: number; reset: number; format: (v: number) => string; disabled: boolean }) {
  return (
    <span title={hint}>
      <Knob label={label} value={track.tune[knob]} min={0} max={max} step={0.01} reset={reset} size={34} color={track.color} disabled={disabled} onChange={(v) => editTune(track, { [knob]: v }, `tune${knob}`)} format={format} />
    </span>
  );
}

export function TuneMore({ track }: { track: StudioTrack }) {
  const { tune } = track;
  const tracks = useStudio((s) => s.doc.tracks);
  const edit = (patch: Partial<StudioTune>, mark?: string) => editTune(track, patch, mark);
  const guides = tracks.filter((t) => t.type === "instrument");
  const follow = guides.some((t) => t.id === tune.follow) ? tune.follow : "";
  const still = tune.wave === "none";
  const instant = tune.algorithm === "live";
  return (
    <div className="absolute inset-x-0 top-12 bottom-0 z-2 flex overflow-y-auto border-t border-border-secondary bg-background-secondary">
      <Column title="Listening" className="w-55">
        <Field label="Voice">
          <Select ariaLabel="Voice type" size="sm" className="h-8 min-w-0 flex-1 rounded-md px-2.5 text-xs" value={tune.range} options={ranges.map((r) => ({ ...r }))} onChange={(range) => edit({ range })} />
        </Field>
        <Field label="Algorithm">
          <Select ariaLabel="Algorithm" size="sm" className="h-8 min-w-0 flex-1 rounded-md px-2.5 text-xs" value={tune.algorithm} options={algorithms.map((a) => ({ ...a }))} onChange={(algorithm) => edit({ algorithm })} />
        </Field>
        <Field label="Notes from">
          <Select ariaLabel="Follow the notes of a track" size="sm" className="h-8 min-w-0 flex-1 rounded-md px-2.5 text-xs" value={follow} options={[{ value: "", label: "The scale" }, ...guides.map((t) => ({ value: t.id, label: t.name }))]} onChange={(id) => edit({ follow: id })} />
        </Field>
        <div className="flex flex-col gap-0.5 text-xs" title="Relaxed keeps tuning breathy or rough singing. Choosy only tunes what is clearly a note.">
          <span className="flex justify-between text-foreground-secondary">
            Tracking <TypeIn label="Tracking" min={0} max={1} value={tune.picky} onChange={(picky) => edit({ picky }, "tunepicky")} format={percent} />
          </span>
          <LineSlider label="Tracking" min={0} max={1} step={0.01} reset={0.5} value={tune.picky} onChange={(picky) => edit({ picky }, "tunepicky")} format={percent} />
          <span className="flex justify-between text-[11px] text-foreground-tertiary">
            <span>Relaxed</span>
            <span>Choosy</span>
          </span>
        </div>
      </Column>
      <Column title="Correction" className="w-70 border-x border-border-secondary">
        <div className="grid grid-cols-4 gap-y-1">
          <TuneDial track={track} knob="humanize" />
          <TuneDial track={track} knob="flex" />
          <TuneDial track={track} knob="natural" label="Vibrato" />
          <TuneDial track={track} knob="harmony" label="Harmony" disabled={tuneStyle(tune.style).voices.length < 2} />
          <TuneDial track={track} knob="transpose" />
          <TuneDial track={track} knob="detune" />
          <TuneDial track={track} knob="throat" disabled={instant} />
        </div>
        <span title="Picks notes from the middle of your vibrato, so a wide one does not jump to the next note.">
          <LabeledSwitch label="Ignore vibrato when picking notes" checked={tune.steady} onChange={(steady) => edit({ steady })} />
        </span>
      </Column>
      <Column title="Added vibrato" className="min-w-0 flex-1">
        <Select ariaLabel="Vibrato shape" size="sm" className="h-8 w-full rounded-md px-2.5 text-xs" value={tune.wave} options={waves.map((w) => ({ ...w }))} onChange={(wave) => edit({ wave })} />
        <div className="grid grid-cols-4 gap-y-1">
          <TuneDial track={track} knob="rate" label="Rate" disabled={still} />
          <TuneDial track={track} knob="depth" label="Depth" disabled={still} />
          <PlainDial track={track} knob="onset" label="Delay" hint="How long a note is held before the vibrato starts." max={2} reset={0.4} format={seconds} disabled={still} />
          <PlainDial track={track} knob="rise" label="Fade in" hint="How long the vibrato takes to reach full depth." max={2} reset={0.4} format={seconds} disabled={still} />
          <PlainDial track={track} knob="vary" label="Variation" hint="Makes every wave a little different." max={1} reset={0.2} format={percent} disabled={still} />
          <PlainDial track={track} knob="swell" label="Loudness" hint="Lets the volume move with the vibrato." max={1} reset={0} format={percent} disabled={still} />
          <PlainDial track={track} knob="open" label="Formant" hint="Lets the throat move with the vibrato." max={1} reset={0} format={percent} disabled={still || instant} />
        </div>
      </Column>
    </div>
  );
}
