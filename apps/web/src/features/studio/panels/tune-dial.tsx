import type { ReactNode } from "react";
import type { StudioTrack, StudioTune } from "@runo/shared";
import { Knob } from "../controls";
import { formatKnob, knobInfo, tuneAt, tuneLane, type TuneKnob } from "../engine/tune-knobs";
import { useAtPlayhead, writeLane } from "../keyframes";
import { useStudio } from "../studio-store";
import { KeyframeButton } from "./keyframe-button";

export const editTune = (track: StudioTrack, patch: Partial<StudioTune>, mark?: string) => useStudio.getState().editTrack(track.id, (t) => ({ ...t, tune: { ...t.tune, ...patch } }), mark);

export function useTuneKnob(track: StudioTrack, knob: TuneKnob) {
  const lane = tuneLane(knob);
  const points = track.automation[lane];
  const keyed = !!points?.length;
  const live = useAtPlayhead(keyed, (beat) => tuneAt(track, knob, beat), points);
  const value = keyed ? live.value : track.tune[knob];
  const change = (next: number) => writeLane(track.id, lane, next) || editTune(track, { [knob]: next }, `tune${knob}`);
  const button: ReactNode = <KeyframeButton track={track} lane={lane} label={knobInfo(knob).label} value={value} hit={keyed && live.hit} />;
  return { value, change, button };
}

export function TuneDial({ track, knob, label, disabled }: { track: StudioTrack; knob: TuneKnob; label?: string; disabled?: boolean }) {
  const info = knobInfo(knob);
  const { value, change, button } = useTuneKnob(track, knob);
  return (
    <span title={info.hint}>
      <Knob label={label ?? info.label} value={value} min={info.min} max={info.max} step={info.step} reset={info.value} center={info.min < 0 ? 0 : undefined} size={34} color={track.color} disabled={disabled} onChange={change} format={(v) => formatKnob(info, v)} corner={disabled ? undefined : button} />
    </span>
  );
}
