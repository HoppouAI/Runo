import { useState, type PointerEvent } from "react";
import { create } from "zustand";
import type { StudioPoint, StudioTrack } from "@runo/shared";
import type { SelectOption } from "@/components/ui/select";
import { snapBeat } from "../actions";
import { dbToPos, posToDb } from "../controls";
import { effectDef, formatParam } from "../engine/effects";
import type { FxParam } from "../engine/fx-core";
import { dragPointer } from "../frames";
import { automationAt, clamp, formatDb, tint, uid } from "../model";
import { useStudio } from "../studio-store";
import { beatAtPointer, rowHeight } from "./view";

export const useAutomationTargets = create<{ targets: Record<string, string>; choose: (trackId: string, key: string) => void }>((set) => ({
  targets: {},
  choose: (trackId, key) => set((s) => ({ targets: { ...s.targets, [trackId]: key } })),
}));

export const automationTarget = (track: StudioTrack, targets: Record<string, string>) => {
  const key = targets[track.id] ?? "volume";
  return key.startsWith("fx:") && !track.effects.some((e) => key.startsWith(`fx:${e.id}:`)) ? "volume" : key;
};

export function automationOptions(track: StudioTrack): SelectOption<string>[] {
  const own: SelectOption<string>[] = [
    { value: "volume", label: "Volume", group: "Track" },
    { value: "pan", label: "Pan", group: "Track" },
  ];
  for (const effect of track.effects) {
    const def = effectDef(effect.type);
    for (const p of def?.params ?? []) if (!p.options) own.push({ value: `fx:${effect.id}:${p.key}`, label: p.label, group: def?.name });
  }
  return own;
}

type Range = { toPos: (value: number) => number; fromPos: (pos: number) => number; base: number; format: (value: number) => string };

function rangeOf(track: StudioTrack, key: string): Range {
  if (key === "volume") return { toPos: dbToPos, fromPos: posToDb, base: track.volume, format: formatDb };
  if (key === "pan") return { toPos: (v) => (1 - v) / 2, fromPos: (p) => 1 - p * 2, base: track.pan, format: (v) => (Math.abs(v) < 0.02 ? "Center" : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? "left" : "right"}`) };
  const [, id, name] = key.split(":");
  const effect = track.effects.find((e) => e.id === id);
  const param = effectDef(effect?.type ?? "")?.params.find((p) => p.key === name) as FxParam | undefined;
  if (!effect || !param) return { toPos: (v) => v, fromPos: (p) => p, base: 0, format: String };
  const { min, max, log } = param;
  return {
    toPos: (v) => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min)),
    fromPos: (p) => (log ? min * Math.pow(max / min, p) : min + (max - min) * p),
    base: effect.params[param.key] ?? param.value,
    format: (v) => formatParam(param, v),
  };
}

export function AutomationLane({ track, pxPerBeat, width }: { track: StudioTrack; pxPerBeat: number; width: number }) {
  const key = useAutomationTargets((s) => automationTarget(track, s.targets));
  const [active, setActive] = useState<string | null>(null);
  const height = rowHeight(track.collapsed);
  const points = track.automation[key] ?? [];
  const range = rangeOf(track, key);
  const pad = 6;
  const yOf = (value: number) => pad + (1 - clamp(range.toPos(value), 0, 1)) * (height - pad * 2);
  const save = (next: StudioPoint[], merge: string) =>
    useStudio.getState().editTrack(track.id, (t) => {
      const automation = { ...t.automation };
      if (next.length > 0) automation[key] = [...next].sort((a, b) => a.beat - b.beat);
      else delete automation[key];
      return { ...t, automation };
    }, merge);

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    useStudio.getState().selectTrack(track.id);
    const box = e.currentTarget.getBoundingClientRect();
    const valueAt = (y: number) => range.fromPos(clamp(1 - (y - box.top - pad) / (height - pad * 2), 0, 1));
    const merge = `!auto${uid()}`;
    const hit = (e.target as SVGElement).dataset.point;
    const id = hit ?? uid();
    const others = points.filter((p) => p.id !== id);
    const put = (x: number, y: number, free: boolean) => save([...others, { id, beat: snapBeat(beatAtPointer(x, pxPerBeat), free), value: valueAt(y) }], merge);
    if (!hit) put(e.clientX, e.clientY, e.ctrlKey);
    setActive(id);
    dragPointer(e, (_dx, _dy, event) => put(event.clientX, event.clientY, event.ctrlKey), () => setActive(null));
  };

  const flat = points.length === 0;
  const line = flat ? `M 0 ${yOf(range.base)} H ${width}` : `M 0 ${yOf(points[0]?.value ?? 0)} ${points.map((p) => `L ${p.beat * pxPerBeat} ${yOf(p.value)}`).join(" ")} H ${width}`;
  const ink = tint(track.color, 0.35);
  const shown = points.find((p) => p.id === active);
  return (
    <svg width={width} height={height} className="absolute inset-0 z-3 cursor-crosshair touch-none" onPointerDown={down}>
      <path d={line} fill="none" stroke={ink} strokeWidth={2} strokeDasharray={flat ? "5 5" : undefined} />
      {points.map((p) => (
        <circle
          key={p.id}
          data-point={p.id}
          cx={p.beat * pxPerBeat}
          cy={yOf(p.value)}
          r={active === p.id ? 6 : 4.5}
          fill={ink}
          stroke="#121114"
          strokeWidth={1.5}
          className="cursor-grab"
          onDoubleClick={(e) => {
            e.stopPropagation();
            save(points.filter((x) => x.id !== p.id), "");
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            save(points.filter((x) => x.id !== p.id), "");
          }}
        >
          <title>{`${range.format(p.value)}. Double click to remove`}</title>
        </circle>
      ))}
      {shown && (
        <text x={shown.beat * pxPerBeat + 10} y={Math.max(14, yOf(shown.value) - 6)} fill="#f3efe6" fontSize={11}>
          {range.format(automationAt(points, shown.beat, range.base))}
        </text>
      )}
    </svg>
  );
}
