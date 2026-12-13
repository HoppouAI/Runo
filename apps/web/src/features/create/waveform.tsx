import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";

export type WaveformMode = "plain" | "range" | "extend" | "prepend";

type Props = {
  peaks: number[];
  duration: number;
  mode: WaveformMode;
  rangeStart: number;
  rangeEnd: number;
  extendBy: number;
  onRange?: (start: number, end: number) => void;
  onExtend?: (seconds: number) => void;
  cut?: number;
  onCut?: (seconds: number) => void;
  position?: number | null;
  playing?: boolean;
  onSeek?: (seconds: number) => void;
  compact?: boolean;
  className?: string;
};

const minExtend = 10;
const maxExtend = 300;

function readColor(el: HTMLElement, name: string) {
  return getComputedStyle(el).getPropertyValue(name).trim() || "#a3a3a3";
}

export function Waveform({ peaks, duration, mode, rangeStart, rangeEnd, extendBy, onRange, onExtend, cut, onCut, position = null, playing = false, onSeek, compact = false, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const played = useRef<HTMLCanvasElement>(null);
  const playedClip = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const scrub = useRef<number | null>(null);
  const clock = useRef({ at: 0, pos: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const drag = useRef<"start" | "end" | "extend" | "cut" | null>(null);
  const growing = mode === "extend" || mode === "prepend";
  const cutting = mode === "extend" && cut !== undefined;
  const base = cutting ? Math.min(duration, Math.max(0, cut)) : duration;
  const lead = mode === "prepend" ? maxExtend : 0;
  const total = growing ? duration + maxExtend : duration;
  const sourceFrac = total > 0 ? duration / total : 1;
  const leadFrac = total > 0 ? lead / total : 0;
  const extendFrac = total > 0 ? (base + extendBy) / total : 1;

  const draw = useCallback(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    const layers = [el, played.current].filter((c): c is HTMLCanvasElement => !!c);
    for (const c of layers) {
      c.width = Math.floor(width * dpr);
      c.height = Math.floor(height * dpr);
      c.style.width = `${width}px`;
    }
    const ctx = el.getContext("2d");
    const over = mode === "plain" ? (played.current?.getContext("2d") ?? null) : null;
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    played.current?.getContext("2d")?.clearRect(0, 0, played.current.width, played.current.height);
    over?.scale(dpr, dpr);
    const barW = 2;
    const gap = 1;
    const sourceWidth = width * sourceFrac;
    const sourceX = width * leadFrac;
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
      const x = sourceX + i * (barW + gap);
      const t = (i / bars) * duration;
      const inRange = mode === "range" ? t >= rangeStart && t <= rangeEnd : true;
      const dropped = cutting && t >= base;
      if (dropped && x < width * extendFrac) continue;
      ctx.fillStyle = mode === "range" ? (inRange ? brand : dim) : dropped ? dim : lit;
      ctx.globalAlpha = dropped ? 0.45 : 1;
      ctx.beginPath();
      ctx.roundRect(x, mid - h / 2, barW, h, 1);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (over) {
        over.fillStyle = brand;
        over.beginPath();
        over.roundRect(x, mid - h / 2, barW, h, 1);
        over.fill();
      }
    }
    if (growing) {
      ctx.fillStyle = brand;
      const step = barW + gap;
      const from = mode === "prepend" ? 0 : cutting ? Math.ceil((width * (base / total)) / step) * step : sourceWidth;
      const to = mode === "prepend" ? sourceX : width;
      const lit = mode === "prepend" ? (x: number) => x >= width * ((maxExtend - extendBy) / total) : (x: number) => x < width * extendFrac;
      for (let x = from; x < to; x += step) {
        if (cutting && !lit(x) && x < sourceWidth) continue;
        const wob = 0.25 + 0.35 * Math.abs(Math.sin(x * 0.11)) + 0.15 * Math.abs(Math.sin(x * 0.037));
        const h = wob * (height - 6);
        ctx.globalAlpha = lit(x) ? 0.35 : 0.08;
        ctx.beginPath();
        ctx.roundRect(x, mid - h / 2, barW, h, 1);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }, [peaks, duration, mode, rangeStart, rangeEnd, sourceFrac, extendFrac, growing, leadFrac, extendBy, total, cutting, base]);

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
      const by = mode === "prepend" ? maxExtend - t : t - base;
      if (which === "cut") onCut?.(Math.min(duration, Math.max(0, Math.round(timeAt(e.clientX) * 10) / 10)));
      else if (which === "extend") onExtend?.(Math.min(maxExtend, Math.max(minExtend, Math.round(by))));
      else if (which === "start") onRange?.(Math.min(t, rangeEnd - 1), rangeEnd);
      else onRange?.(rangeStart, Math.max(t, rangeStart + 1));
    },
    [base, duration, mode, onCut, onExtend, onRange, rangeEnd, rangeStart, total],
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

  const grab = (which: "start" | "end" | "extend" | "cut") => (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = which;
  };

  useEffect(() => {
    clock.current = { at: performance.now(), pos: position ?? 0 };
  }, [position]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const now = scrub.current ?? (position === null ? null : Math.min(duration, clock.current.pos + (playing ? (performance.now() - clock.current.at) / 1000 : 0)));
      const frac = now === null || total <= 0 ? 0 : Math.min(1, (now + lead) / total);
      if (playedClip.current) playedClip.current.style.width = `${frac * 100}%`;
      if (head.current) {
        head.current.style.left = `${frac * 100}%`;
        head.current.style.opacity = now === null ? "0" : "1";
      }
      if (playing || scrub.current !== null) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [position, playing, duration, total, lead, scrubbing]);

  const clampSource = (t: number) => Math.min(duration, Math.max(0, t - lead));

  const startScrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!onSeek || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    scrub.current = clampSource(timeAt(e.clientX));
    setScrubbing(true);
  };

  const moveScrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    const t = clampSource(timeAt(e.clientX));
    setHover(t);
    if (scrub.current !== null) scrub.current = t;
  };

  const endScrub = () => {
    if (scrub.current === null) return;
    const t = scrub.current;
    scrub.current = null;
    clock.current = { at: performance.now(), pos: t };
    setScrubbing(false);
    onSeek?.(t);
  };

  const pct = (t: number) => `${(total > 0 ? t / total : 0) * 100}%`;
  const handle = "absolute top-0 bottom-0 flex w-3 cursor-ew-resize touch-none items-center justify-center";

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        ref={box}
        onPointerDown={startScrub}
        onPointerMove={moveScrub}
        onPointerUp={endScrub}
        onPointerCancel={endScrub}
        onPointerLeave={() => setHover(null)}
        className={cn("relative w-full touch-none select-none overflow-hidden", compact ? "h-[2.6875rem] rounded-md bg-background-glass-thin" : "h-20 rounded-xl border border-white/20 bg-background-secondary", onSeek && "cursor-pointer")}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full" />
        <div ref={playedClip} className="pointer-events-none absolute inset-y-0 left-0 w-0 overflow-hidden">
          <canvas ref={played} className="absolute inset-y-0 left-0 h-full max-w-none" />
        </div>
        {onSeek && hover !== null && !scrubbing && (
          <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground-primary/40" style={{ left: pct(hover + lead) }}>
            <span className={cn("absolute top-1 rounded bg-black/60 px-1 font-mono text-[10px] text-foreground-primary tabular-nums", (hover + lead) / Math.max(total, 1) > 0.85 ? "right-1.5" : "left-1.5")}>{formatDuration(hover)}</span>
          </div>
        )}
        <div ref={head} className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground-primary opacity-0 shadow-[0_0_6px_rgba(0,0,0,0.6)]" />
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
        {growing && (
          <>
            {cutting ? (
              <div role="slider" aria-label="Continue from" aria-valuenow={base} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onPointerDown={grab("cut")} className={cn(handle, "-translate-x-1/2")} style={{ left: pct(base) }}>
                <span className="h-full w-0.5 rounded-full bg-foreground-primary" />
                <span className="absolute top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-foreground-primary" />
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground-inactive/60" style={{ left: pct(mode === "prepend" ? lead : duration) }} />
            )}
            <div role="slider" aria-label={mode === "prepend" ? "Intro length" : "Extend length"} aria-valuenow={extendBy} aria-valuemin={minExtend} aria-valuemax={maxExtend} tabIndex={0} onPointerDown={grab("extend")} className={cn(handle, "-translate-x-1/2")} style={{ left: pct(mode === "prepend" ? lead - extendBy : base + extendBy) }}>
              <span className="h-full w-0.5 rounded-full bg-accent-brand" />
              <span className="absolute top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand" />
            </div>
          </>
        )}
      </div>
      {!compact && mode !== "plain" && (
        <div className="flex justify-between font-mono text-[10px] text-foreground-tertiary tabular-nums">
          <span>0:00</span>
          {mode === "range" && (
            <span className="text-accent-brand">
              {formatDuration(rangeStart)} to {formatDuration(rangeEnd)}
            </span>
          )}
          {growing && (
            <span className="text-accent-brand">
              {cutting && base < duration ? `from ${formatDuration(base)}, ` : ""}+{formatDuration(extendBy)}
            </span>
          )}
          <span>{formatDuration(growing ? base + extendBy : total)}</span>
        </div>
      )}
    </div>
  );
}
