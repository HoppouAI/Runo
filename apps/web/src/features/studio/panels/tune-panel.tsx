import { useEffect, useState } from "react";
import { ArrowUpDown, AudioWaveform, Bird, Bot, Bug, Building2, Candy, Church, ChevronsDown, ChevronsUp, CloudFog, Diamond, Feather, Flame, Gamepad2, Gem, Ghost, Headphones, Layers3, LoaderCircle, Moon, Mountain, Orbit, Phone, Settings2, Triangle, UsersRound, Zap, type LucideIcon } from "lucide-react";
import { studioNoteNames, type StudioScale, type StudioTrack, type StudioTune } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { LineSlider, Meter } from "../controls";
import { detectKey } from "../engine/key";
import { closeInput, inputLevel, openInput, useInput } from "../engine/recorder";
import { tuneGroups, tuneNotes, tuneStyle, tuneStyles, type TuneGroup } from "../engine/tune-styles";
import { scaleLabels } from "../model";
import { useStudio } from "../studio-store";
import { LabeledSwitch } from "../transport";
import { StripControls } from "./strip-controls";
import { StrengthKnob } from "./tune-knob";

const icons: Record<string, LucideIcon> = {
  classic: Diamond, double: UsersRound, stack: Layers3, soft: Feather, third: ChevronsUp, octaves: ArrowUpDown,
  street: Building2, rasp: Flame, deep: Mountain, duet: ChevronsDown, haze: CloudFog, phone: Phone,
  sugar: Candy, tiny: Bird, glass: Gem, pixel: Gamepad2, overload: Zap, helium: Triangle,
  android: Bot, engine: Church, hive: Bug, visitor: Orbit, ghost: Ghost, drone: Moon,
};

const scaleOptions = [{ value: "project", label: "Project Key" }, ...(Object.keys(scaleLabels) as StudioScale[]).map((value) => ({ value: value as string, label: scaleLabels[value] })), { value: "custom", label: "Custom" }];

const algorithms = [
  { value: "clean", label: "Clean", description: "The clear, modern tuned sound you hear on most records." },
  { value: "natural", label: "Natural", description: "Keeps the size of your voice, so big shifts and harmonies sound like a person." },
  { value: "live", label: "Live", description: "Almost no delay, for hearing yourself while you sing. A little less exact." },
] as const;

const pads = [
  { n: 1, names: ["C♯", "D♭"], at: "col-start-2" },
  { n: 3, names: ["D♯", "E♭"], at: "col-start-4" },
  { n: 6, names: ["F♯", "G♭"], at: "col-start-8" },
  { n: 8, names: ["G♯", "A♭"], at: "col-start-10" },
  { n: 10, names: ["A♯", "B♭"], at: "col-start-12" },
];

function InputColumn({ track }: { track: StudioTrack }) {
  const input = useInput();
  const recording = useStudio((s) => s.recording);
  const ready = input.devices.length > 0;
  useEffect(() => () => void (useStudio.getState().recording || useInput.getState().monitor || closeInput()), [track.id]);
  return (
    <div className="flex w-64 shrink-0 flex-col gap-2.5 p-3">
      <span className="text-[13px]">Input</span>
      {ready ? (
        <Select ariaLabel="Microphone" size="sm" className="h-9 w-full rounded-lg px-3" disabled={recording} value={input.deviceId || (input.devices[0]?.id ?? "")} options={input.devices.map((d) => ({ value: d.id, label: d.label }))} onChange={(deviceId) => input.change({ deviceId })} />
      ) : (
        <button type="button" onClick={() => void openInput().catch(say)} className="h-9 rounded-lg bg-background-glass-thick text-[13px] font-medium hover:bg-background-glass-dense">
          Turn on the microphone
        </button>
      )}
      <Select ariaLabel="Channels" size="sm" className="h-9 w-full rounded-lg px-3" disabled={recording} value={input.stereo ? "stereo" : "mono"} options={[{ value: "mono", label: "Mono" }, { value: "stereo", label: "Stereo" }]} onChange={(v) => input.change({ stereo: v === "stereo" })} />
      {input.error && <span className="text-xs text-accent-error">{input.error}</span>}
      <div className="mt-1 flex items-center gap-4">
        <div className="flex flex-1 flex-col items-center gap-2">
          <span className="text-[13px]">Input Level</span>
          <Meter read={inputLevel} className="h-1 w-full" />
        </div>
        <button
          type="button"
          aria-pressed={input.monitor}
          title="Hear yourself while you sing. Use headphones, or it will howl."
          onClick={() => (input.change({ monitor: !input.monitor }), ready || void openInput().catch(say))}
          className={cn("flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", input.monitor ? "bg-foreground-primary text-ink-50" : "bg-background-glass-thick hover:bg-background-glass-dense")}
        >
          <Headphones size={15} /> Monitoring
        </button>
      </div>
      <span className="mt-1">
        <LabeledSwitch label="Remove background noise" checked={input.clean} onChange={(clean) => input.change({ clean })} />
      </span>
    </div>
  );
}

function NotePads({ tune, notes, root, onRoot, onNotes }: { tune: StudioTune; notes: boolean[]; root: number; onRoot: (key: number) => void; onNotes: (notes: boolean[]) => void }) {
  const locked = !tune.custom && tune.useProjectKey;
  const press = (n: number) => (tune.custom ? onNotes(notes.map((on, i) => (i === n ? !on : on))) : onRoot(n));
  const look = (n: number) => (n === root && !tune.custom ? "border-foreground-primary bg-foreground-primary text-ink-50" : notes[n] ? "border-foreground-primary text-foreground-primary" : "border-border-primary text-foreground-tertiary");
  return (
    <div className="grid w-60 grid-cols-14 gap-x-0.5 gap-y-2" title={locked ? "These follow the project key" : tune.custom ? "Click the notes you want to land on" : "Pick the key"}>
      {pads.map(({ n, names, at }) => (
        <button key={n} type="button" disabled={locked} aria-label={studioNoteNames[n]} aria-pressed={notes[n]} onClick={() => press(n)} className={cn("relative row-start-1 h-7.5 w-full rounded-md border text-[11px] leading-none font-semibold", at, "col-span-2 mx-auto max-w-8", look(n))}>
          <span className="absolute top-0.5 left-1">{names[0]}</span>
          <span className="absolute right-1 bottom-0.5">{names[1]}</span>
        </button>
      ))}
      {[0, 2, 4, 5, 7, 9, 11].map((n) => (
        <button key={n} type="button" disabled={locked} aria-label={studioNoteNames[n]} aria-pressed={notes[n]} onClick={() => press(n)} className={cn("col-span-2 row-start-2 mx-auto h-7.5 w-full max-w-8 rounded-md border text-[13px] font-semibold", look(n))}>
          {studioNoteNames[n]}
        </button>
      ))}
    </div>
  );
}

export function TunePanel({ track }: { track: StudioTrack }) {
  const { tune } = track;
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const [more, setMore] = useState(false);
  const [listening, setListening] = useState(false);
  const style = tuneStyle(tune.style);
  const [group, setGroup] = useState<TuneGroup>(style.group);
  useEffect(() => setGroup(style.group), [style.group]);
  const { root, notes } = tuneNotes(tune, { key, scale });
  const edit = (patch: Partial<StudioTune>, mark?: string) => useStudio.getState().editTrack(track.id, (t) => ({ ...t, tune: { ...t.tune, ...patch } }), mark);
  const pickScale = (value: string) => {
    if (value === "custom") edit({ custom: notes, key: root, useProjectKey: false });
    else if (value === "project") edit({ custom: null, useProjectKey: true });
    else edit({ custom: null, useProjectKey: false, key: root, scale: value as StudioScale });
  };
  const detect = async () => {
    setListening(true);
    try {
      const found = await detectKey(track);
      if (!found) throw new Error("Record or add some singing on this track first");
      edit({ key: found.key, scale: found.scale, custom: null, useProjectKey: false });
      toast.success(`This track sounds like ${studioNoteNames[found.key]} ${found.scale}`);
    } catch (err) {
      say(err);
    }
    setListening(false);
  };
  return (
    <div className="flex h-full min-w-0">
      <InputColumn track={track} />
      <div className="flex min-w-0 flex-1 overflow-x-auto px-2 py-3">
        <section aria-label="Pitch Correction" className="relative m-auto flex h-full max-h-74 min-h-66 w-190 shrink-0 flex-col overflow-hidden rounded-md border border-border-secondary">
          <header className="flex h-12 shrink-0 items-center gap-3 px-3">
            <span className="flex flex-1">
              <Switch size="sm" label="Pitch Correction" checked={tune.on} onChange={(on) => edit({ on })} />
            </span>
            <h3 className={cn("text-[15px] font-semibold", !tune.on && "text-foreground-tertiary")}>Pitch Correction</h3>
            <span className="flex flex-1 justify-end gap-2">
              <button type="button" disabled={listening} onClick={() => void detect()} className="flex h-7.5 items-center gap-2 rounded-full bg-background-glass-thick px-3 text-[13px] font-semibold hover:bg-background-glass-dense">
                {listening && <LoaderCircle size={13} className="animate-spin" />} Detect Key
              </button>
              <button type="button" aria-label="More pitch settings" aria-pressed={more} title="More settings" onClick={() => setMore(!more)} className={cn("flex h-7.5 w-9 items-center justify-center rounded-full", more ? "bg-foreground-primary text-ink-50" : "bg-background-glass-thick hover:bg-background-glass-dense")}>
                <Settings2 size={15} />
              </button>
            </span>
          </header>
          <div className={cn("grid min-h-0 flex-1 grid-cols-3 items-start px-3 pt-3", !tune.on && "opacity-50")}>
            <div className="flex flex-col items-center gap-3">
              <div className="flex w-42 flex-col gap-1">
                <span className="text-[13px] text-foreground-secondary">Category</span>
                <Select ariaLabel="Category" size="sm" className="h-8 w-full rounded-md px-3 text-[13px]" value={group} options={tuneGroups.map((g) => ({ value: g, label: g }))} onChange={setGroup} />
              </div>
              <div className="grid w-full grid-cols-3 gap-1.5">
                {tuneStyles
                  .filter((s) => s.group === group)
                  .map((s) => {
                    const Icon = icons[s.id] ?? AudioWaveform;
                    return (
                      <button key={s.id} type="button" aria-pressed={tune.style === s.id} title={s.blurb} onClick={() => edit({ style: s.id, on: true })} className={cn("flex h-11.5 flex-col items-center justify-center gap-1 rounded-[5px] border text-[11px] font-semibold", tune.style === s.id ? "border-foreground-primary bg-foreground-primary text-ink-50" : "border-border-primary text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary")}>
                        <Icon size={17} strokeWidth={1.75} />
                        {s.name}
                      </button>
                    );
                  })}
              </div>
            </div>
            <StrengthKnob value={tune.amount} group={style.group} on={tune.on} onChange={(amount) => edit({ amount }, "tune")} />
            <div className="flex flex-col items-center gap-5">
              <div className="flex w-42 flex-col gap-1">
                <span className="text-[13px] text-foreground-secondary">Scale</span>
                <Select ariaLabel="Scale" size="sm" className="h-8 w-full rounded-md px-3 text-[13px]" value={tune.custom ? "custom" : tune.useProjectKey ? "project" : (tune.scale as string)} options={scaleOptions} onChange={pickScale} />
              </div>
              <NotePads tune={tune} notes={notes} root={root} onRoot={(k) => edit({ key: k })} onNotes={(custom) => edit({ custom })} />
              {tune.useProjectKey && key === null && !tune.custom && <span className="-mt-2 px-4 text-center text-[11px] text-foreground-tertiary">No project key yet. Detect it or pick a scale for a tighter pull.</span>}
            </div>
          </div>
          {more && (
            <div className="absolute inset-x-0 bottom-0 grid h-15 grid-cols-2 items-center border-t border-border-secondary bg-background-secondary">
              <div className="flex items-center justify-center gap-3 text-[13px]">
                <span className="text-foreground-secondary">Algorithm</span>
                <Select ariaLabel="Algorithm" size="sm" className="h-8 w-44 rounded-md px-3 text-[13px]" value={tune.algorithm} options={algorithms.map((a) => ({ ...a }))} onChange={(algorithm) => edit({ algorithm })} />
              </div>
              <div className="flex h-8 items-center justify-center gap-3 border-l border-border-secondary text-[13px]">
                <span className="text-foreground-secondary">Harmony Mix</span>
                <LineSlider label="Harmony Mix" className="w-28" min={0} max={1} step={0.01} reset={1} value={tune.harmony} onChange={(harmony) => edit({ harmony }, "harmony")} format={(v) => `${Math.round(v * 100)}%`} />
                <span className="w-10 text-foreground-secondary tabular-nums">{Math.round(tune.harmony * 100)}%</span>
              </div>
            </div>
          )}
        </section>
      </div>
      <StripControls track={track} />
    </div>
  );
}
