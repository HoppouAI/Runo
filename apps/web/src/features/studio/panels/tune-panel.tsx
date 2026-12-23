import { useEffect } from "react";
import type { StudioScale, StudioTrack, StudioTune } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { Knob, Meter } from "../controls";
import { tuneStyles } from "../engine/effects";
import { closeInput, inputLevel, openInput, useInput } from "../engine/recorder";
import { scaleLabels } from "../model";
import { useStudio } from "../studio-store";
import { KeyButtons, LabeledSwitch } from "../transport";
import { StripControls } from "./strip-controls";

const scaleOptions = (Object.keys(scaleLabels) as StudioScale[]).map((value) => ({ value: value as string, label: scaleLabels[value] }));

function InputBox({ track }: { track: StudioTrack }) {
  const input = useInput();
  const recording = useStudio((s) => s.recording);
  const ready = input.devices.length > 0;
  useEffect(() => () => void (useStudio.getState().recording || useInput.getState().monitor || closeInput()), [track.id]);
  return (
    <div className="flex w-52 shrink-0 flex-col gap-3 border-r border-border-primary pr-4">
      <span className="text-[11px] text-foreground-tertiary">Microphone</span>
      {ready ? (
        <Select ariaLabel="Microphone" size="sm" className="h-8" disabled={recording} value={input.deviceId || (input.devices[0]?.id ?? "")} options={input.devices.map((d) => ({ value: d.id, label: d.label }))} onChange={(deviceId) => input.change({ deviceId })} />
      ) : (
        <button type="button" onClick={() => void openInput().catch(say)} className="h-9 rounded-full bg-background-glass-thick text-sm font-medium hover:bg-background-glass-dense">
          Turn on the microphone
        </button>
      )}
      {input.error && <span className="text-xs text-accent-error">{input.error}</span>}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] text-foreground-tertiary">Input level</span>
        <Meter read={inputLevel} className="h-2 w-full" />
      </div>
      <LabeledSwitch label="Hear yourself (use headphones)" checked={input.monitor} onChange={(monitor) => (input.change({ monitor }), ready || void openInput().catch(say))} />
      <LabeledSwitch label="Record in stereo" checked={input.stereo} onChange={(stereo) => input.change({ stereo })} />
      <LabeledSwitch label="Browser noise removal" checked={input.clean} onChange={(clean) => input.change({ clean })} />
    </div>
  );
}

export function TunePanel({ track }: { track: StudioTrack }) {
  const { tune } = track;
  const edit = (patch: Partial<StudioTune>, key?: string) => useStudio.getState().editTrack(track.id, (t) => ({ ...t, tune: { ...t.tune, ...patch } }), key);
  const projectKey = useStudio((s) => s.doc.key);
  return (
    <div className="flex h-full min-w-0 gap-5 p-4">
      <InputBox track={track} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center justify-between">
          <LabeledSwitch label="Pitch correction" checked={tune.on} onChange={(on) => edit({ on })} />
          {tune.on && tune.useProjectKey && projectKey === null && <span className="text-xs text-foreground-tertiary">Pick a key in the bar on top for a tighter pull. Without one it snaps to the nearest note.</span>}
        </div>
        <div className={cn("flex min-h-0 flex-1 gap-6", !tune.on && "opacity-45")}>
          <div className="grid min-h-0 min-w-0 flex-1 auto-rows-min grid-cols-3 gap-1.5 overflow-y-auto">
            {tuneStyles.map((s) => (
              <button key={s.id} type="button" aria-pressed={tune.style === s.id} onClick={() => edit({ style: s.id, on: true })} className={cn("flex flex-col rounded-lg px-3 py-2 text-left", tune.style === s.id ? "text-ink-50" : "bg-background-tertiary hover:bg-background-quaternary")} style={tune.style === s.id ? { background: track.color } : undefined}>
                <span className="text-[13px] font-semibold">{s.name}</span>
                <span className={cn("text-[11px]", tune.style === s.id ? "opacity-80" : "text-foreground-tertiary")}>{s.blurb}</span>
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center">
            <Knob label="Strength" size={116} min={0} max={1} value={tune.amount} reset={0.7} color={track.color} onChange={(amount) => edit({ amount }, "tune")} format={(v) => (v < 0.25 ? "Gentle" : v < 0.6 ? "Natural" : v < 0.9 ? "Tight" : "Hard")} />
          </div>
          <div className="flex w-64 shrink-0 flex-col gap-3">
            <LabeledSwitch label="Use the project key" checked={tune.useProjectKey} onChange={(useProjectKey) => edit({ useProjectKey })} />
            <Select ariaLabel="Scale" size="sm" className="h-8" disabled={tune.useProjectKey} value={tune.scale as string} options={scaleOptions} onChange={(scale) => edit({ scale: scale as StudioScale })} />
            <KeyButtons disabled={tune.useProjectKey} value={tune.useProjectKey ? projectKey : tune.key} onChange={(key) => edit({ key })} />
          </div>
        </div>
      </div>
      <StripControls track={track} />
    </div>
  );
}
