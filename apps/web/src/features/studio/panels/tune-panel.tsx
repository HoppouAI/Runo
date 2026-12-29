import { useEffect, useState } from "react";
import { ArrowUpDown, AudioWaveform, Bird, Bot, Bug, Building2, Candy, Church, ChevronsDown, ChevronsUp, CloudFog, Diamond, Feather, Flame, Gamepad2, Gem, Ghost, Headphones, Layers3, LoaderCircle, Moon, Mountain, Orbit, Phone, Settings2, Triangle, UsersRound, X, Zap, type LucideIcon } from "lucide-react";
import { studioNoteNames, type StudioScale, type StudioTrack, type StudioTune } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { Meter } from "../controls";
import { detectSong } from "../engine/key";
import { closeInput, inputLevel, openInput, useInput } from "../engine/recorder";
import { tuneNotes } from "../engine/tune-knobs";
import { tuneGroups, tuneStyle, tuneStyles, type TuneGroup } from "../engine/tune-styles";
import { retempo, scaleLabels } from "../model";
import { useStudio } from "../studio-store";
import { LabeledSwitch } from "../transport";
import { NotePads } from "./note-pads";
import { StripControls } from "./strip-controls";
import { editTune, useTuneKnob } from "./tune-dial";
import { StrengthKnob } from "./tune-knob";
import { TuneMore } from "./tune-more";

const icons: Record<string, LucideIcon> = {
  classic: Diamond, double: UsersRound, stack: Layers3, soft: Feather, third: ChevronsUp, octaves: ArrowUpDown,
  street: Building2, rasp: Flame, deep: Mountain, duet: ChevronsDown, haze: CloudFog, phone: Phone,
  sugar: Candy, tiny: Bird, glass: Gem, pixel: Gamepad2, overload: Zap, helium: Triangle,
  android: Bot, engine: Church, hive: Bug, visitor: Orbit, ghost: Ghost, drone: Moon,
};

const scaleOptions = [{ value: "project", label: "Project Key" }, ...(Object.keys(scaleLabels) as StudioScale[]).map((value) => ({ value: value as string, label: scaleLabels[value] })), { value: "custom", label: "Custom" }];

function InputColumn({ track }: { track: StudioTrack }) {
  const input = useInput();
  const recording = useStudio((s) => s.recording);
  const ready = input.devices.length > 0;
  useEffect(() => () => void (useStudio.getState().recording || useInput.getState().monitor || closeInput()), [track.id]);
  return (
    <div className="flex w-64 shrink-0 flex-col gap-2.5 p-3 max-md:order-1 max-md:w-full">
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

export function TunePanel({ track }: { track: StudioTrack }) {
  const { tune } = track;
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const [more, setMore] = useState(false);
  const [listening, setListening] = useState(false);
  const [found, setFound] = useState<Awaited<ReturnType<typeof detectSong>>>(null);
  const strength = useTuneKnob(track, "amount");
  const style = tuneStyle(tune.style);
  const [group, setGroup] = useState<TuneGroup>(style.group);
  useEffect(() => setGroup(style.group), [style.group]);
  useEffect(() => setFound(null), [track.id]);
  const { root, notes } = tuneNotes(tune, { key, scale });
  const edit = (patch: Partial<StudioTune>) => editTune(track, patch);
  const keyLabel = found && `${studioNoteNames[found.key]} ${found.scale}`;
  const pickScale = (value: string) => {
    if (value === "custom") edit({ custom: notes, key: root, useProjectKey: false });
    else if (value === "project") edit({ custom: null, bypass: null, useProjectKey: true });
    else edit({ custom: null, bypass: null, useProjectKey: false, key: root, scale: value as StudioScale });
  };
  const detect = async () => {
    setListening(true);
    try {
      const heard = await detectSong(track);
      if (!heard) throw new Error("Record or add some singing on this track first");
      edit({ key: heard.key, scale: heard.scale, custom: null, bypass: null, useProjectKey: false });
      setMore(false);
      if (useStudio.getState().trackId === track.id) setFound(heard);
    } catch (err) {
      say(err);
    }
    setListening(false);
  };
  const useForProject = (bpm: number | null) => {
    if (!found) return;
    const { key, scale } = found;
    useStudio.getState().edit((doc) => ({ ...(bpm ? retempo(doc, bpm) : doc), key, scale }));
    toast.success(`The project is now in ${keyLabel}${bpm ? ` at ${bpm} bpm` : ""}`);
    setFound(null);
  };
  return (
    <div className="flex h-full min-w-0 max-md:flex-col max-md:overflow-y-auto">
      <InputColumn track={track} />
      <div className="flex min-w-0 flex-1 overflow-x-auto px-2 py-3 max-md:flex-none max-md:overflow-visible">
        <section aria-label="Pitch Correction" className="relative m-auto flex h-full max-h-74 min-h-66 w-190 shrink-0 flex-col max-md:h-auto max-md:max-h-none max-md:w-full overflow-hidden rounded-md border border-border-secondary">
          <header className="flex h-12 shrink-0 items-center gap-3 px-3">
            <span className="flex flex-1 max-md:flex-none">
              <Switch size="sm" label="Pitch Correction" checked={tune.on} onChange={(on) => edit({ on })} />
            </span>
            <h3 className={cn("text-[15px] font-semibold max-md:flex-1", !tune.on && "text-foreground-tertiary")}>Pitch Correction</h3>
            <span className="flex flex-1 justify-end gap-2 max-md:flex-none">
              <button type="button" disabled={listening} onClick={() => void detect()} className="flex h-7.5 items-center gap-2 rounded-full bg-background-glass-thick px-3 whitespace-nowrap text-[13px] font-semibold hover:bg-background-glass-dense">
                {listening && <LoaderCircle size={13} className="animate-spin" />} Detect Key
              </button>
              <button type="button" aria-label="More pitch settings" aria-pressed={more} title="More settings" onClick={() => setMore(!more)} className={cn("flex h-7.5 w-9 items-center justify-center rounded-full", more ? "bg-foreground-primary text-ink-50" : "bg-background-glass-thick hover:bg-background-glass-dense")}>
                <Settings2 size={15} />
              </button>
            </span>
          </header>
          <div className={cn("grid min-h-0 flex-1 grid-cols-3 items-start px-3 pt-3 max-md:flex-none max-md:grid-cols-1 max-md:gap-5 max-md:pb-4", !tune.on && "opacity-50")}>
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
                      <button key={s.id} type="button" aria-pressed={tune.style === s.id} title={s.blurb} onClick={() => edit({ style: s.id, on: true })} className={cn("flex h-13.5 flex-col items-center justify-center gap-1.5 rounded-md border text-[11px] leading-none font-semibold", tune.style === s.id ? "border-foreground-primary bg-foreground-primary text-ink-50" : "border-border-primary text-foreground-secondary hover:bg-background-glass-thin hover:text-foreground-primary")}>
                        <Icon size={16} strokeWidth={1.75} />
                        {s.name}
                      </button>
                    );
                  })}
              </div>
            </div>
            <StrengthKnob value={strength.value} group={style.group} on={tune.on} onChange={strength.change} corner={strength.button} />
            <div className="flex flex-col items-center gap-4">
              <div className="flex w-42 flex-col gap-1">
                <span className="text-[13px] text-foreground-secondary">Scale</span>
                <Select ariaLabel="Scale" size="sm" className="h-8 w-full rounded-md px-3 text-[13px]" value={tune.custom ? "custom" : tune.useProjectKey ? "project" : (tune.scale as string)} options={scaleOptions} onChange={pickScale} />
              </div>
              <NotePads track={track} notes={notes} root={root} />
              {tune.useProjectKey && key === null && !tune.custom && <span className="-mt-2 px-4 text-center text-[11px] text-foreground-tertiary">No project key yet. Detect it or pick a scale for a tighter pull.</span>}
            </div>
          </div>
          {found && !more && (
            <div className="absolute inset-x-0 bottom-0 flex h-11 items-center gap-2 border-t border-border-secondary bg-background-secondary px-3 text-[13px] max-md:static max-md:order-first max-md:h-auto max-md:flex-wrap max-md:border-b max-md:py-2.5">
              <span className="min-w-0 flex-1 truncate text-foreground-secondary">
                Sounds like <b className="font-semibold text-foreground-primary">{keyLabel}</b>
                {found.bpm && (
                  <>
                    {" at "}
                    <b className="font-semibold text-foreground-primary">{found.bpm} bpm</b>
                  </>
                )}
              </span>
              {found.bpm && (
                <button type="button" onClick={() => useForProject(null)} className="h-7.5 rounded-full bg-background-glass-thick px-3 font-semibold hover:bg-background-glass-dense">
                  Only the key
                </button>
              )}
              <button type="button" onClick={() => useForProject(found.bpm)} className="h-7.5 rounded-full bg-foreground-primary px-3 font-semibold text-ink-50 hover:bg-ink-800">
                {found.bpm ? "Set project key and BPM" : "Set project key"}
              </button>
              <button type="button" aria-label="Close" title="Close" onClick={() => setFound(null)} className="flex size-7 items-center justify-center rounded-full text-foreground-tertiary hover:text-foreground-primary">
                <X size={15} />
              </button>
            </div>
          )}
          {more && <TuneMore track={track} />}
        </section>
      </div>
      <StripControls track={track} />
    </div>
  );
}
