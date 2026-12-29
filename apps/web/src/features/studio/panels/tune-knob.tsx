import { useEffect, useRef, useState, type ReactNode } from "react";
import { Knob } from "../controls";
import type { TuneGroup } from "../engine/tune-styles";
import { TypeIn } from "../type-in";

export const groupColors: Record<TuneGroup, string> = { Essentials: "#4a9be6", "Hip Hop": "#e9a93b", Hyperpop: "#e46f9a", "Sci-Fi": "#2fc4c9" };
const dim = "var(--color-ink-250)";
const turn = (pos: number) => ((pos * 240 - 120 - 90) * Math.PI) / 180;
const point = (pos: number, radius: number) => `${(80 + radius * Math.cos(turn(pos))).toFixed(2)} ${(80 + radius * Math.sin(turn(pos))).toFixed(2)}`;
const line = (count: number, radius: (pos: number, i: number) => number) => `M ${Array.from({ length: count + 1 }, (_, i) => point(i / count, radius(i / count, i))).join(" L ")}`;

const paths: Partial<Record<TuneGroup, string>> = {
  Hyperpop: line(52, (_, i) => (i % 2 ? 77 : 68)),
  "Sci-Fi": line(300, (pos) => 72.5 + 4 * Math.sin(pos * Math.PI * 2 * 21)),
};

function Ring({ group, pos, on }: { group: TuneGroup; pos: number; on: boolean }) {
  const color = on ? groupColors[group] : "var(--color-ink-400)";
  const path = paths[group];
  if (path) {
    return (
      <>
        <path d={path} fill="none" stroke={dim} strokeWidth={2.6} strokeLinejoin="round" />
        <path d={path} fill="none" stroke={color} strokeWidth={2.6} strokeLinejoin="round" pathLength={1} strokeDasharray={`${pos} 2`} opacity={pos > 0.002 ? 1 : 0} />
      </>
    );
  }
  const count = group === "Hip Hop" ? 17 : 48;
  return Array.from({ length: count }, (_, i) => {
    const at = i / (count - 1);
    const lit = pos > 0.002 && at <= pos + 0.001;
    const outer = group === "Hip Hop" ? 77 : 70 + at * 8;
    return <path key={i} d={`M ${point(at, group === "Hip Hop" ? 69 : 66)} L ${point(at, outer)}`} stroke={lit ? color : dim} strokeWidth={group === "Hip Hop" ? 9 : 2.6} />;
  });
}

const percent = (v: number) => `${Math.round(v * 100)}%`;
const words = (v: number) => (v < 0.01 ? "Softest" : v < 0.25 ? "Barely" : v < 0.5 ? "Light" : v < 0.75 ? "Medium" : v < 0.97 ? "Strong" : "Hardest");

export function StrengthKnob({ value, group, on, onChange, corner }: { value: number; group: TuneGroup; on: boolean; onChange: (value: number) => void; corner?: ReactNode }) {
  const [turning, setTurning] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    setTurning(true);
    const timer = setTimeout(() => setTurning(false), 900);
    return () => clearTimeout(timer);
  }, [value]);
  return (
    <div className="flex flex-col items-center" title="How fast notes get pulled into tune. All the way up is instant, lower lets slides and vibrato through.">
      <Knob
        label="Strength"
        hideLabel
        className="w-auto"
        size={176}
        min={0}
        max={1}
        value={value}
        reset={0.7}
        corner={corner}
        onChange={onChange}
        format={(v) => `${Math.round(v * 100)}%, ${words(v)}`}
        face={(pos) => (
          <svg viewBox="0 0 160 160" className="size-full">
            <Ring group={group} pos={pos} on={on} />
            <circle cx={80} cy={80} r={57} fill="var(--color-ink-150)" stroke="var(--color-ink-200)" />
            <line x1={80} y1={34} x2={80} y2={47} stroke={on ? "var(--color-ink-950)" : "var(--color-ink-450)"} strokeWidth={2.4} strokeLinecap="round" transform={`rotate(${pos * 240 - 120} 80 80)`} />
          </svg>
        )}
      />
      <TypeIn label="Strength" value={value} min={0} max={1} onChange={onChange} format={percent} className="relative -mt-3 text-sm text-foreground-primary">
        {turning ? percent(value) : words(value)}
      </TypeIn>
    </div>
  );
}
