import { useId, useRef, useState, type PointerEvent } from "react";
import type { VoiceTraining } from "@runo/shared";
import { useElementWidth } from "@/lib/use-mobile";

const height = 116;
const pad = { top: 10, right: 10, bottom: 20, left: 10 };
const count = (n: number) => n.toLocaleString("en-US");

export function TrainChart({ training }: { training: VoiceTraining }) {
  return training.points.length < 2 ? null : <Curve training={training} />;
}

function Curve({ training }: { training: VoiceTraining }) {
  const { points, keptStep } = training;
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box);
  const label = useId();
  const [at, setAt] = useState<number | null>(null);
  const last = points.at(-1);
  if (!last) return null;

  const low = Math.min(...points.map((p) => p.score));
  const high = Math.max(...points.map((p) => p.score));
  const span = Math.max(high - low, 0.005);
  const end = Math.max(training.status === "training" ? training.steps : 0, last.step);
  const x = (step: number) => pad.left + (step / end) * Math.max(1, width - pad.left - pad.right);
  const y = (score: number) => pad.top + ((high - score) / span) * (height - pad.top - pad.bottom);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.step).toFixed(1)},${y(p.score).toFixed(1)}`).join("");
  const kept = points.find((p) => p.step === keptStep);
  const hover = at === null ? null : points[at];
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => Math.abs(x(p.step) - px) < Math.abs(x((points[best] as typeof p).step) - px) && (best = i));
    setAt(best);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span id={label} className="text-foreground-secondary">
          How far off it sounds
        </span>
        <span className="tabular-nums text-foreground-tertiary">{hover ? `Step ${count(hover.step)}: ${hover.score.toFixed(3)}${hover.step === keptStep ? ", kept" : ""}` : "Lower is better"}</span>
      </div>
      <div ref={box} style={{ height }} className="relative w-full overflow-hidden rounded-xl bg-background-primary">
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-labelledby={label} onPointerMove={move} onPointerLeave={() => setAt(null)} className="block touch-pan-y">
            <line x1={pad.left} x2={width - pad.right} y1={height - pad.bottom} y2={height - pad.bottom} className="stroke-border-primary" />
            {kept && <line x1={x(kept.step)} x2={x(kept.step)} y1={pad.top} y2={height - pad.bottom} strokeDasharray="3 3" className="stroke-foreground-inactive" />}
            <path d={line} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-accent-brand" />
            {hover && hover !== kept && <circle cx={x(hover.step)} cy={y(hover.score)} r={4} strokeWidth={2} className="fill-accent-brand stroke-background-primary" />}
            {kept && <circle cx={x(kept.step)} cy={y(kept.score)} r={5} strokeWidth={2} className="fill-foreground-primary stroke-background-primary" />}
            <text x={pad.left} y={height - 6} className="fill-foreground-tertiary text-[10px]">
              0
            </text>
            <text x={width - pad.right} y={height - 6} textAnchor="end" className="fill-foreground-tertiary text-[10px] tabular-nums">
              {count(end)} steps
            </text>
            {kept && x(kept.step) > 60 && x(kept.step) < width - 110 && (
              <text x={x(kept.step)} y={height - 6} textAnchor="middle" className="fill-foreground-secondary text-[10px] tabular-nums">
                Best at {count(kept.step)}
              </text>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}
