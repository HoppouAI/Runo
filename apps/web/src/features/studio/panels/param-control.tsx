import type { StudioEffect, StudioTrack } from "@runo/shared";
import { Select } from "@/components/ui/select";
import { Knob } from "../controls";
import { knobKey, valuesAt } from "../engine/automation";
import { effectDef, formatParam } from "../engine/effects";
import type { FxParam } from "../engine/fx-core";
import { pluginValue } from "../engine/plugins";
import { useAtPlayhead, writeKnob } from "../keyframes";
import { useStudio } from "../studio-store";
import { TypeIn } from "../type-in";
import { KeyframeButton, SwitchKeyframes } from "./keyframe-button";

type ControlProps = { track: StudioTrack; effect: StudioEffect; param: FxParam; kind: "knob" | "big" | "fader" | "menu" | "plugin" };

export function ParamControl({ track, effect, param, kind }: ControlProps) {
  const lane = knobKey(effect.id, param.key);
  const points = track.automation[lane];
  const keyed = !!points?.length;
  const base = effect.params[param.key] ?? param.value;
  const live = useAtPlayhead(keyed, (beat) => valuesAt(track, effect, beat)[param.key] ?? base, points);
  const value = keyed ? live.value : base;
  const change = (v: number) => {
    if (writeKnob(track.id, effect.id, param.key, v)) return;
    const set = (e: StudioEffect) => (e.id === effect.id ? { ...e, params: { ...e.params, [param.key]: v } } : e);
    useStudio.getState().editTrack(track.id, (t) => ({ ...t, effects: t.effects.map(set) }), `fx${effect.id}${param.key}`);
  };
  const cue = effectDef(effect.type)?.cue;
  const button = param.toggle && cue ? <SwitchKeyframes track={track} lane={lane} label={`${cue.on} or ${cue.off.toLowerCase()} at the playhead`} on={cue.on} off={cue.off} hit={keyed && live.hit} /> : <KeyframeButton track={track} lane={lane} label={param.label} value={value} hit={keyed && live.hit} />;
  if (kind === "plugin" && param.options)
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <span title={param.label} className="line-clamp-2 text-center text-[11px] leading-tight text-foreground-tertiary">
          {param.label}
        </span>
        <span className="flex items-center gap-0.5">
          <Select ariaLabel={param.label} size="sm" className="h-7 min-w-0 flex-1 px-2" value={String(Math.round(value))} options={param.options.map((label, i) => ({ value: String(i), label }))} onChange={(v) => change(Number(v))} />
          {button}
        </span>
      </div>
    );
  if (kind === "menu")
    return (
      <div className="flex items-center gap-1">
        <Select ariaLabel={param.label} size="sm" className="h-7 min-w-0 flex-1 px-3" value={String(Math.round(value))} options={(param.options ?? []).map((label, i) => ({ value: String(i), label }))} onChange={(v) => change(Number(v))} />
        {button}
      </div>
    );
  if (kind === "fader")
    return (
      <div className="flex h-full flex-col items-center">
        <Fader param={param} value={value} onChange={change} color={track.color} />
        {button}
      </div>
    );
  return (
    <Knob
      label={param.label}
      value={value}
      min={param.min}
      max={param.max}
      log={param.log}
      reset={param.value}
      center={param.min < 0 && param.max > 0 ? 0 : undefined}
      step={param.step ?? (param.unit === "st" ? 1 : undefined)}
      size={kind === "big" ? 92 : 42}
      color={track.color}
      onChange={change}
      format={(v) => formatParam(param, v)}
      read={param.texts && ((shown) => pluginValue(param, shown))}
      wrap={kind === "plugin"}
      className={kind === "plugin" ? "w-full" : undefined}
      corner={button}
    />
  );
}

function Fader({ param, value, onChange, color }: { param: FxParam; value: number; onChange: (v: number) => void; color: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-1" title={`${param.label}: ${formatParam(param, value)}`}>
      <TypeIn label={param.label} value={value} min={param.min} max={param.max} onChange={onChange} format={(v) => `${v > 0 ? "+" : ""}${Number(v.toFixed(1))}`} className="text-[10px] text-foreground-secondary" />
      <input
        type="range"
        aria-label={param.label}
        min={param.min}
        max={param.max}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(param.value)}
        className="min-h-0 w-5 flex-1 cursor-ns-resize [direction:rtl] [writing-mode:vertical-lr]"
        style={{ accentColor: color }}
      />
      <span className="text-[10px] text-foreground-tertiary">{param.label}</span>
    </div>
  );
}
