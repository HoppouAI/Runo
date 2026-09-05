import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";

export type WaveformMode = "plain" | "range" | "extend";

type Props = {
  peaks: number[];
  duration: number;
  mode: WaveformMode;
  rangeStart: number;
  rangeEnd: number;
  extendBy: number;
  onRange?: (start: number, end: number) => void;
  onExtend?: (seconds: number) => void;
  className?: string;
};

const minExtend = 10;
const maxExtend = 300;

function readColor(el: HTMLElement, name: string) {
  return getComputedStyle(el).getPropertyValue(name).trim() || "#a3a3a3";
}

export function Waveform({ peaks, duration, mode, rangeStart, rangeEnd, extendBy, onRange, onExtend, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<"start" | "end" | "extend" | null>(null);
  const total = mode === "extend" ? duration + maxExtend : duration;
  const sourceFrac = total > 0 ? duration / total : 1;
  const extendFrac = total > 0 ? (duration + extendBy) / total : 1;

  const draw = useCallback(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.floor(width * dpr);
    el.height = Math.floor(height * dpr);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    const barW = 2;
    const gap = 1;
    const sourceWidth = width * sourceFrac;
    const bars = Math.max(1, Math.floor(sourceWidth / (barW + gap)));
    const dim = readColor(host, "--color-foreground-inactive");
    const lit = readColor(host, "--color-foreground-primary");
    const brand = readColor(host, "--color-accent-brand");
    const mid = height / 2;
    for (let i = 0; i < bars; i++) {
      const from = Math.floor((i / bars) * peaks.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / bars) * peaks.length));
      let peak = 0;
      for (let p = from; p < to; p++) peak = Math.max(peak, peaks[p] ?? 0);
      const h = Math.max(2, peak * (height - 6));
      const x = i * (barW + gap);
      const t = (i / bars) * duration;
      const inRange = mode === "range" ? t >= rangeStart && t <= rangeEnd : true;
      ctx.fillStyle = mode === "range" ? (inRange ? brand : dim) : lit;
      ctx.beginPath();
      ctx.roundRect(x, mid - h / 2, barW, h, 1);
      ctx.fill();
    }
    if (mode === "extend") {
      ctx.fillStyle = brand;
      const startX = sourceWidth;
      const endX = width * extendFrac;
      for (let x = startX; x < width; x += barW + gap) {
        const wob = 0.25 + 0.35 * Math.abs(Math.sin(x * 0.11)) + 0.15 * Math.abs(Math.sin(x * 0.037));
        const h = wob * (height - 6);
        ctx.globalAlpha = x < endX ? 0.35 : 0.08;
        ctx.beginPath();
        ctx.roundRect(x, mid - h / 2, barW, h, 1);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }, [peaks, duration, mode, rangeStart, rangeEnd, sourceFrac, extendFrac]);

  useEffect(() => {
    draw();
    const host = box.current;
    if (!host) return;
    const ro = new ResizeObserver(draw);
    ro.observe(host);
    return () => ro.disconnect();
  }, [draw]);

  const timeAt = (clientX: number) => {
    const host = box.current;
    if (!host) return 0;
    const rect = host.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return frac * total;
  };

  const onMove = useCallback(
    (e: PointerEvent) => {
      const which = drag.current;
      if (!which) return;
      const t = Math.round(timeAt(e.clientX) * 2) / 2;
      if (which === "extend") onExtend?.(Math.min(maxExtend, Math.max(minExtend, Math.round(t - duration))));
      else if (which === "start") onRange?.(Math.min(t, rangeEnd - 1), rangeEnd);
      else onRange?.(rangeStart, Math.max(t, rangeStart + 1));
    },
    [duration, onExtend, onRange, rangeEnd, rangeStart, total],
  );

  useEffect(() => {
    const up = () => {
      drag.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  }, [onMove]);

  const grab = (which: "start" | "end" | "extend") => (e: ReactPointerEvent) => {
    e.preventDefault();
    drag.current = which;
  };

  const pct = (t: number) => `${(total > 0 ? t / total : 0) * 100}%`;
  const handle = "absolute top-0 bottom-0 flex w-3 cursor-ew-resize touch-none items-center justify-center";

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div ref={box} className="relative h-16 w-full select-none overflow-hidden rounded-lg bg-background-primary">
        <canvas ref={canvas} className="absolute inset-0 size-full" />
        {mode === "range" && (
          <>
            <div className="pointer-events-none absolute inset-y-0 bg-accent-brand/10" style={{ left: pct(rangeStart), width: pct(rangeEnd - rangeStart) }} />
            <div role="slider" aria-label="Section start" aria-valuenow={rangeStart} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onPointerDown={grab("start")} className={cn(handle, "-translate-x-1/2")} style={{ left: pct(rangeStart) }}>
              <span className="h-full w-0.5 rounded-full bg-accent-brand" />
              <span className="absolute top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand" />
            </div>
            <div role="slider" aria-label="Section end" aria-valuenow={rangeEnd} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onPointerDown={grab("end")} className={cn(handle, "-translate-x-1/2")} style={{ left: pct(rangeEnd) }}>
              <span className="h-full w-0.5 rounded-full bg-accent-brand" />
              <span className="absolute top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand" />
            </div>
          </>
        )}
        {mode === "extend" && (
          <>
            <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground-inactive/60" style={{ left: pct(duration) }} />
            <div role="slider" aria-label="Extend length" aria-valuenow={extendBy} aria-valuemin={minExtend} aria-valuemax={maxExtend} tabIndex={0} onPointerDown={grab("extend")} className={cn(handle, "-translate-x-1/2")} style={{ left: pct(duration + extendBy) }}>
              <span className="h-full w-0.5 rounded-full bg-accent-brand" />
              <span className="absolute top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand" />
            </div>
          </>
        )}
      </div>
      <div className="flex justify-between font-mono text-[10px] text-foreground-tertiary tabular-nums">
        <span>0:00</span>
        {mode === "range" && (
          <span className="text-accent-brand">
            {formatDuration(rangeStart)} to {formatDuration(rangeEnd)}
          </span>
        )}
        {mode === "extend" && <span className="text-accent-brand">+{formatDuration(extendBy)}</span>}
        <span>{formatDuration(mode === "extend" ? duration + extendBy : total)}</span>
      </div>
    </div>
  );
}
