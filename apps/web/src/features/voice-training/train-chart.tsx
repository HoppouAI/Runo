import { useEffect, useRef, useState, type PointerEvent } from "react";
import { voiceOutlook, type VoiceTraining, type VoiceTrainPoint } from "@runo/shared";
import { cn } from "@/lib/cn";
import { count } from "./train-text";

const pad = { top: 34, right: 18, bottom: 28, left: 50 };
const verdicts: Record<string, string> = { improving: "Got better", flat: "No real change", worse: "Got worse" };

function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => entry && setBox({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, ...box };
}

function ticks(from: number, to: number, wanted: number) {
  const rough = (to - from) / wanted;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= rough) ?? rough;
  const out: number[] = [];
  for (let v = Math.ceil(from / step - 1e-9) * step; v <= to + step * 1e-6; v += step) out.push(v);
  return out;
}

const path = (points: VoiceTrainPoint[], x: (s: number) => number, y: (v: number) => number) => points.map((p, i) => `${i ? "L" : "M"}${x(p.step).toFixed(1)},${y(p.score).toFixed(1)}`).join("");

type Zone = { from: number; to: number; label: string; tone: "good" | "level" | "worse" };

const zoneFill = { good: "fill-accent-brand/6", level: "fill-foreground-primary/4", worse: "fill-accent-error/12" };
const zoneText = { good: "fill-foreground-secondary", level: "fill-foreground-tertiary", worse: "fill-accent-error" };

export function TrainChart({ training: t }: { training: VoiceTraining }) {
  const { ref, width, height } = useBox();
  const [at, setAt] = useState<number | null>(null);
  const { points } = t;
  const last = points.at(-1);
  const live = t.status === "training";
  const o = voiceOutlook(t);

  const body = () => {
    if (!last || width < 120 || height < 120) return null;
    const end = live ? Math.max(t.steps, last.step) : last.step;
    const before = t.baseId ? t.startScore : null;
    const all = [...points.flatMap((p) => [p.score, p.raw]), ...(before === null ? [] : [before])];
    const low = Math.min(...all);
    const high = Math.max(...all);
    const room = Math.max(high - low, 0.004) * 0.1;
    const right = width - pad.right;
    const floor = height - pad.bottom;
    const x = (step: number) => pad.left + (step / end) * (right - pad.left);
    const y = (v: number) => pad.top + ((high + room - v) / (high - low + 2 * room)) * (floor - pad.top);
    const levelFrom = o.levelFrom !== null && last.step - o.levelFrom >= 100 ? o.levelFrom : null;
    const levelTo = o.worseFrom ?? last.step;
    const zones: Zone[] = [
      { from: 0, to: levelFrom ?? o.worseFrom ?? last.step, label: "Getting better", tone: "good" },
      ...(levelFrom !== null && levelTo > levelFrom ? [{ from: levelFrom, to: levelTo, label: "Leveled off", tone: "level" as const }] : []),
      ...(o.worseFrom !== null ? [{ from: o.worseFrom, to: last.step, label: "Overtraining", tone: "worse" as const }] : []),
    ];
    const stops = live && o.stopAt < end ? o.stopAt : null;
    const stopText = o.levelFrom !== null || o.worseFrom !== null ? (width < 480 ? "Likely stop" : "Likely stops here") : "Earliest stop";
    const stopLeft = stops !== null && x(stops) + 8 + stopText.length * 6.4 > right;
    let taken = stops === null ? right + 8 : stopLeft ? x(stops) - 12 - stopText.length * 6.4 : x(stops) + 8;
    const labels = zones.toReversed().flatMap((z) => {
      const size = z.label.length * 6.4;
      const from = Math.min(x(z.from) + 8, taken - size - 12);
      if (from < (z.tone === "worse" ? pad.left : x(z.from) + 8)) return [];
      taken = from;
      return [{ ...z, at: from }];
    });
    const kept = points.find((p) => p.step === t.keptStep);
    const hover = at === null ? null : points[at];
    const lowest = points.reduce((a, b) => (b.score < a.score ? b : a));
    const move = (e: PointerEvent<SVGSVGElement>) => {
      const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
      setAt(points.reduce((best, p, i) => (Math.abs(x(p.step) - px) < Math.abs(x(points[best]?.step ?? 0) - px) ? i : best), 0));
    };
    const keptX = kept ? Math.min(Math.max(x(kept.step), pad.left + 32), right - 30) : 0;
    const overKept = points.filter((p) => Math.abs(x(p.step) - keptX) < 44).map((p) => y(Math.max(p.score, p.raw)));
    const keptY = Math.max(pad.top + 12, Math.min(...overKept, floor) - 12);
    return (
      <>
        <svg width={width} height={height} role="img" aria-label={`How far the voice is off at each check, from ${points[0]?.score.toFixed(3)} at step ${points[0]?.step} to ${last.score.toFixed(3)} at step ${last.step}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} className="absolute inset-0 block touch-pan-y">
          {zones.map((z) => (
            <g key={z.label}>
              <rect x={x(z.from)} y={pad.top - 24} width={Math.max(0, x(z.to) - x(z.from))} height={floor - pad.top + 24} className={zoneFill[z.tone]} />
              {z.from > 0 && <line x1={x(z.from)} x2={x(z.from)} y1={pad.top - 24} y2={floor} className={z.tone === "worse" ? "stroke-accent-error/50" : "stroke-border-secondary"} />}
            </g>
          ))}
          {labels.map((l) => (
            <text key={l.label} x={l.at} y={pad.top - 9} className={cn("text-[11px] font-medium", zoneText[l.tone])}>
              {l.label}
            </text>
          ))}
          {ticks(low - room, high + room, Math.max(3, Math.floor((floor - pad.top) / 48))).map((v) => (
            <g key={v}>
              <line x1={pad.left} x2={right} y1={y(v)} y2={y(v)} className="stroke-border-primary" />
              <text x={pad.left - 10} y={y(v) + 3.5} textAnchor="end" className="fill-foreground-tertiary text-[11px] tabular-nums">
                {v.toFixed(3)}
              </text>
            </g>
          ))}
          <line x1={pad.left} x2={right} y1={floor} y2={floor} className="stroke-border-secondary" />
          {ticks(0, end, Math.max(2, Math.floor((right - pad.left) / 110))).map((v) => (
            <text key={v} x={x(v)} y={height - 9} textAnchor={v === 0 ? "start" : x(v) > right - 16 ? "end" : "middle"} className="fill-foreground-tertiary text-[11px] tabular-nums">
              {v === 0 ? "Step 0" : count(v)}
            </text>
          ))}
          {stops !== null && (
            <g>
              <line x1={x(stops)} x2={x(stops)} y1={pad.top - 24} y2={floor} strokeDasharray="4 4" className="stroke-foreground-tertiary" />
              <text x={x(stops) + (stopLeft ? -8 : 8)} y={pad.top - 9} textAnchor={stopLeft ? "end" : "start"} className="fill-foreground-secondary text-[11px] font-medium">
                {stopText}
              </text>
            </g>
          )}
          {before !== null && <line x1={pad.left} x2={right} y1={y(before)} y2={y(before)} strokeDasharray="6 4" strokeWidth={1.5} className="stroke-foreground-secondary" />}
          {hover && <line x1={x(hover.step)} x2={x(hover.step)} y1={pad.top} y2={floor} className="stroke-foreground-inactive" />}
          {points.map((p) => (
            <circle key={p.step} cx={x(p.step)} cy={y(p.raw)} r={2} className="fill-foreground-inactive" />
          ))}
          <path d={path(points, x, y)} fill="none" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" className="stroke-accent-brand" />
          {live && <circle cx={x(last.step)} cy={y(last.score)} r={9} className="animate-pulse fill-accent-brand/30 motion-reduce:animate-none" />}
          {live && <circle cx={x(last.step)} cy={y(last.score)} r={4.5} className="fill-accent-brand" />}
          {hover && <circle cx={x(hover.step)} cy={y(hover.score)} r={5} strokeWidth={2} className="fill-accent-brand stroke-background-primary" />}
          {kept && !live && (
            <g>
              <circle cx={x(kept.step)} cy={y(kept.score)} r={6} strokeWidth={2.5} className="fill-foreground-primary stroke-background-primary" />
              <text x={keptX} y={keptY} textAnchor="middle" className="fill-foreground-primary text-xs font-medium">
                Your voice
              </text>
            </g>
          )}
        </svg>
        {hover && (
          <div style={{ left: Math.min(Math.max(x(hover.step), 92), width - 92), top: Math.max(4, y(Math.max(hover.score, hover.raw)) - 92) }} className="popup pointer-events-none absolute z-10 w-44 -translate-x-1/2 rounded-xl px-3 py-2 text-xs">
            <p className="flex justify-between gap-2 font-medium text-foreground-primary tabular-nums">
              <span>Step {count(hover.step)}</span>
              <span>{hover.score.toFixed(4)}</span>
            </p>
            <p className="flex justify-between gap-2 text-foreground-tertiary tabular-nums">
              <span>This check alone</span>
              <span>{hover.raw.toFixed(4)}</span>
            </p>
            <p className={cn("mt-1", hover.verdict === "worse" ? "text-accent-error" : "text-foreground-secondary")}>
              {[verdicts[hover.verdict] ?? "", hover.step === t.keptStep ? "kept" : "", hover === lowest ? "lowest" : ""].filter(Boolean).join(", ") || (hover.step <= o.gainStep ? "Got better" : "No real change")}
            </p>
          </div>
        )}
      </>
    );
  };

  return (
    <div ref={ref} className="relative min-h-0 flex-1 overflow-hidden">
      {last ? body() : <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-foreground-tertiary">{live ? "The first check comes in at step 50" : t.status === "failed" || t.status === "stopped" ? "It ended before the first check" : "The graph starts once it is training"}</p>}
    </div>
  );
}
