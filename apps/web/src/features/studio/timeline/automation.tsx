import { useRef, useState, type PointerEvent } from "react";
import type { StudioPoint, StudioTrack } from "@runo/shared";
import type { SelectOption } from "@/components/ui/select";
import { snapBeat } from "../actions";
import { isPower, knobKey, powerKey } from "../engine/automation";
import { effectDef } from "../engine/effects";
import { tuneKnobs, tuneLane } from "../engine/tune-knobs";
import { tuneStyle } from "../engine/tune-styles";
import { dragPointer } from "../frames";
import { laneOf, savePoints, useAutomationTargets } from "../keyframes";
import { clamp, tint, uid } from "../model";
import { useStudio } from "../studio-store";
import { KeyframeEditor } from "./keyframe-editor";
import { beatAtPointer, rowHeight } from "./view";

export const automationTarget = (track: StudioTrack, targets: Record<string, string>) => {
  const key = targets[track.id] ?? "volume";
  return key.startsWith("fx:") && !track.effects.some((e) => key.startsWith(`fx:${e.id}:`)) ? "volume" : key;
};

export function automationOptions(track: StudioTrack): SelectOption<string>[] {
  const mark = (key: string, label: string) => (track.automation[key]?.length ? `${label} •` : label);
  const own: SelectOption<string>[] = [
    { value: "volume", label: mark("volume", "Volume"), group: "Track" },
    { value: "pan", label: mark("pan", "Pan"), group: "Track" },
    { value: "reverb", label: mark("reverb", "Reverb"), group: "Track" },
    ...(track.effects.length > 0 ? [{ value: "blend", label: mark("blend", "Effects blend"), group: "Track" }] : []),
  ];
  if (track.type === "audio" && track.tune.on) {
    const { style, wave } = track.tune;
    const idle = { harmony: tuneStyle(style).voices.length < 2, rate: wave === "none", depth: wave === "none" } as Partial<Record<string, boolean>>;
    for (const { key, label } of tuneKnobs) if (!idle[key] || track.automation[tuneLane(key)]?.length) own.push({ value: tuneLane(key), label: mark(tuneLane(key), label), group: "Pitch Correction" });
  }
  const names = new Map<string, number>();
  for (const effect of track.effects) {
    const def = effectDef(effect.type);
    if (!def) continue;
    const count = (names.get(def.name) ?? 0) + 1;
    names.set(def.name, count);
    const group = count > 1 ? `${def.name} ${count}` : def.name;
    const power = powerKey(effect.id);
    own.push({ value: power, label: mark(power, `${group} on/off`), group });
    for (const p of def.params) {
      const key = knobKey(effect.id, p.key);
      own.push({ value: key, label: mark(key, p.label), group });
    }
  }
  if (track.effects.length < 24) own.push({ value: "add", label: "Add an effect", group: "More" });
  return own;
}

const pad = 6;

export function AutomationLane({ track, pxPerBeat, width }: { track: StudioTrack; pxPerBeat: number; width: number }) {
  const key = useAutomationTargets((s) => automationTarget(track, s.targets));
  const [active, setActive] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const height = rowHeight(track.collapsed);
  const points = track.automation[key] ?? [];
  const lane = laneOf(track, key);
  const yOf = (value: number) => pad + (1 - clamp(lane.toPos(value), 0, 1)) * (height - pad * 2);
  const save = (next: StudioPoint[], merge?: string) => savePoints(track.id, key, next, merge);

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (editing) return setEditing(null);
    useStudio.getState().selectTrack(track.id);
    const box = e.currentTarget.getBoundingClientRect();
    const valueAt = (y: number) => lane.fromPos(clamp(1 - (y - box.top - pad) / (height - pad * 2), 0, 1));
    const merge = `!auto${uid()}`;
    const hit = points.find((p) => p.id === (e.target as SVGElement).dataset.point);
    const id = hit?.id ?? uid();
    const others = points.filter((p) => p.id !== id);
    const put = (x: number, y: number, free: boolean) => save([...others, { ...hit, id, beat: snapBeat(beatAtPointer(x, pxPerBeat), free), value: valueAt(y) }], merge);
    if (!hit) put(e.clientX, e.clientY, e.ctrlKey);
    setActive(id);
    dragPointer(e, (_dx, _dy, event) => put(event.clientX, event.clientY, event.ctrlKey), () => setActive(null));
  };

  const flat = points.length === 0;
  const first = points[0]?.value ?? lane.base;
  const start = !lane.toggle || flat ? first : isPower(key) ? (first < 0.5 ? 1 : 0) : 0;
  const jumps = (i: number) => lane.stepped || !!points[i - 1]?.hold;
  const line = `M 0 ${yOf(start)} ${points.map((p, i) => `${jumps(i) ? `H ${p.beat * pxPerBeat} V` : `L ${p.beat * pxPerBeat}`} ${yOf(p.value)}`).join(" ")} H ${width}`;
  const spans = lane.toggle ? [{ beat: 0, value: start }, ...points].map((p, i) => ({ on: p.value >= 0.5, x: p.beat * pxPerBeat, end: (points[i]?.beat ?? width / pxPerBeat) * pxPerBeat })).filter((s) => s.on && !flat) : [];
  const ink = tint(track.color, 0.35);
  const shown = points.find((p) => p.id === active);
  return (
    <>
      <svg ref={svg} width={width} height={height} className="absolute inset-0 z-3 cursor-crosshair touch-none" onPointerDown={down}>
        {spans.map((s, i) => (
          <rect key={i} x={s.x} y={yOf(1)} width={Math.max(0, s.end - s.x)} height={height - pad * 2} fill={ink} opacity={0.2} />
        ))}
        <path d={line} fill="none" stroke={ink} strokeWidth={2} strokeDasharray={flat ? "5 5" : undefined} />
        {points.map((p) => (
          <circle
            key={p.id}
            data-point={p.id}
            cx={p.beat * pxPerBeat}
            cy={yOf(p.value)}
            r={active === p.id || editing === p.id ? 6 : 4.5}
            fill={ink}
            stroke={editing === p.id ? "var(--color-foreground-primary)" : "#121114"}
            strokeWidth={1.5}
            className="cursor-grab"
            onDoubleClick={(e) => {
              e.stopPropagation();
              save(points.filter((x) => x.id !== p.id));
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setEditing(p.id);
            }}
          >
            <title>{`${lane.format(p.value)}. Right click for exact numbers, double click to remove`}</title>
          </circle>
        ))}
        {shown && (
          <text x={shown.beat * pxPerBeat + 10} y={Math.max(14, yOf(shown.value) - 6)} fill="#f3efe6" fontSize={11}>
            {lane.format(shown.value)}
          </text>
        )}
      </svg>
      {editing && <KeyframeEditor points={points} id={editing} lane={lane} anchor={() => svg.current?.querySelector(`[data-point="${editing}"]`) ?? null} onSave={save} onPick={setEditing} onClose={() => setEditing(null)} />}
    </>
  );
}
