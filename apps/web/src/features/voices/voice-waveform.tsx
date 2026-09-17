import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { VoiceRange } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import { clamp, formatClock, tickStep } from "./voice-range-math";

type Colors = { dim: string; brand: string };

function readColors(el: HTMLElement): Colors {
  const css = getComputedStyle(el);
  const read = (name: string) => css.getPropertyValue(name).trim() || "#a3a3a3";
  return { dim: read("--color-foreground-inactive"), brand: read("--color-accent-brand") };
}

function drawBars(ctx: CanvasRenderingContext2D, peaks: number[], duration: number, from: number, to: number, width: number, height: number, ranges: VoiceRange[], colors: Colors, barW: number, gap: number, pad: number) {
  ctx.clearRect(0, 0, width, height);
  if (peaks.length === 0 || duration <= 0) return;
  const bars = Math.max(1, Math.floor(width / (barW + gap)));
  const span = to - from;
  const mid = height / 2;
  for (let i = 0; i < bars; i++) {
    const t0 = from + (i / bars) * span;
    const t1 = from + ((i + 1) / bars) * span;
    const p0 = Math.floor((t0 / duration) * peaks.length);
    const p1 = Math.max(p0 + 1, Math.ceil((t1 / duration) * peaks.length));
    let peak = 0;
    for (let p = p0; p < p1; p++) peak = Math.max(peak, peaks[p] ?? 0);
    const h = Math.max(2, peak * (height - pad));
    const tm = (t0 + t1) / 2;
    const inside = ranges.some((r) => tm >= r.start && tm <= r.end);
    ctx.fillStyle = inside ? colors.brand : colors.dim;
    ctx.globalAlpha = inside ? 1 : 0.5;
    ctx.beginPath();
    ctx.roundRect(i * (barW + gap), mid - h / 2, barW, h, Math.min(1, barW / 2));
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function useCanvas(draw: (ctx: CanvasRenderingContext2D, width: number, height: number, host: HTMLDivElement) => void, onSize?: (width: number) => void) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useCallback(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    onSize?.(width);
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.floor(width * dpr);
    el.height = Math.floor(height * dpr);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    draw(ctx, width, height, host);
  }, [draw, onSize]);
  useEffect(() => {
    paint();
    const host = box.current;
    if (!host) return;
    const ro = new ResizeObserver(paint);
    ro.observe(host);
    return () => ro.disconnect();
  }, [paint]);
  return { box, canvas };
}

type WaveformProps = { peaks: number[]; duration: number; from: number; to: number; ranges: VoiceRange[]; onWidth: (w: number) => void };

export function WaveformCanvas({ peaks, duration, from, to, ranges, onWidth }: WaveformProps) {
  const draw = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number, host: HTMLDivElement) => drawBars(ctx, peaks, duration, from, to, width, height, ranges, readColors(host), 2, 1, 14), [peaks, duration, from, to, ranges]);
  const { box, canvas } = useCanvas(draw, onWidth);
  return (
    <div ref={box} className="pointer-events-none absolute inset-0">
      <canvas ref={canvas} className="size-full" />
    </div>
  );
}

type RulerProps = { from: number; to: number; width: number };

export function TimeRuler({ from, to, width }: RulerProps) {
  const span = to - from;
  const step = tickStep(span, width);
  const fine = step < 1;
  const first = Math.ceil(from / step) * step;
  const ticks: number[] = [];
  for (let t = first; t <= to + 0.001; t += step) ticks.push(Math.round(t * 10) / 10);
  const minor = step / (step >= 10 ? 5 : 2);
  const minors: number[] = [];
  for (let t = Math.ceil(from / minor) * minor; t <= to + 0.001; t += minor) minors.push(t);
  return (
    <div className="relative h-5 w-full select-none overflow-hidden font-mono text-[10px] text-foreground-tertiary tabular-nums">
      {minors.map((t) => (
        <span key={`m${t}`} className="absolute top-0 h-1 w-px bg-border-primary" style={{ left: `${((t - from) / span) * 100}%` }} />
      ))}
      {ticks.map((t) => (
        <span key={t} className="absolute top-0 flex flex-col items-start" style={{ left: `${((t - from) / span) * 100}%` }}>
          <span className="h-2 w-px bg-foreground-inactive" />
          <span className="-translate-x-1/2 leading-3">{formatClock(t, fine)}</span>
        </span>
      ))}
    </div>
  );
}

type OverviewProps = { peaks: number[]; duration: number; ranges: VoiceRange[]; from: number; to: number; position: number; onScroll: (start: number) => void; onSeek: (t: number) => void };

export function Overview({ peaks, duration, ranges, from, to, position, onScroll, onSeek }: OverviewProps) {
  const draw = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number, host: HTMLDivElement) => drawBars(ctx, peaks, duration, 0, duration, width, height, ranges, readColors(host), 1, 1, 6), [peaks, duration, ranges]);
  const { box, canvas } = useCanvas(draw);
  const drag = useRef<{ offset: number } | null>(null);
  const span = to - from;
  const zoomed = span < duration - 0.01;
  const timeAt = (clientX: number) => {
    const host = box.current;
    if (!host) return 0;
    const rect = host.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1) * duration;
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      onScroll(timeAt(e.clientX) - d.offset);
    };
    const up = () => {
      drag.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  });
  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const t = timeAt(e.clientX);
    if (zoomed && t >= from && t <= to) drag.current = { offset: t - from };
    else if (zoomed) {
      onScroll(t - span / 2);
      drag.current = { offset: span / 2 };
    } else onSeek(t);
  };
  const pct = (t: number) => `${(t / duration) * 100}%`;
  return (
    <div ref={box} onPointerDown={down} className={cn("relative h-8 w-full touch-none select-none overflow-hidden rounded-lg bg-background-primary", zoomed ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}>
      <canvas ref={canvas} className="pointer-events-none size-full" />
      {zoomed && <div className="pointer-events-none absolute inset-y-0 rounded-md bg-white/10 ring-1 ring-white/30 ring-inset" style={{ left: pct(from), width: pct(span) }} />}
      <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground-primary" style={{ left: pct(position) }} />
    </div>
  );
}
