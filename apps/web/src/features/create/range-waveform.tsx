import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/cn";

type Props = {
  peaks: number[];
  duration: number;
  start: number;
  end: number;
  onRange: (start: number, end: number) => void;
  minLength?: number;
  maxLength?: number;
  position?: number | null;
  playing?: boolean;
  onSeek?: (seconds: number) => void;
};

type Drag = { kind: "start" | "end" | "move"; offset: number };

const snap = (t: number) => Math.round(t * 10) / 10;

export function clockTenths(seconds: number) {
  const t = Math.max(0, Math.round(seconds * 10) / 10);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

export function parseClockTenths(text: string) {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d*)?|\.\d+)\s*$/.exec(text);
  if (!m) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2]);
}

export function TimePill({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      value={draft ?? clockTenths(value)}
      onFocus={(e) => {
        setDraft(clockTenths(value));
        e.currentTarget.select();
      }}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d.:]/g, ""))}
      onBlur={() => {
        const n = draft === null ? null : parseClockTenths(draft);
        if (n !== null) onCommit(Math.round(n * 10) / 10);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
      className="w-[4.75rem] rounded-md border border-white/10 bg-transparent px-1.5 py-0.5 text-center text-sm text-foreground-secondary tabular-nums outline-none focus:border-white/30 focus:text-foreground-primary"
    />
  );
}

export function RangeWaveform({ peaks, duration, start, end, onRange, minLength = 1, maxLength = Infinity, position = null, playing = false, onSeek }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const clock = useRef({ at: 0, pos: 0 });
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<Drag["kind"] | null>(null);

  const draw = useCallback(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.floor(width * dpr);
    el.height = Math.floor(height * dpr);
    el.style.width = `${width}px`;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    const barW = 2;
    const gap = 1;
    const bars = Math.max(1, Math.floor(width / (barW + gap)));
    const mid = height / 2;
    ctx.fillStyle = getComputedStyle(host).getPropertyValue("--color-foreground-primary").trim() || "#f3efe6";
    for (let i = 0; i < bars; i++) {
      const from = Math.floor((i / bars) * peaks.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / bars) * peaks.length));
      let peak = 0;
      for (let p = from; p < to; p++) peak = Math.max(peak, peaks[p] ?? 0);
      const h = Math.max(2, peak * (height - 16));
      ctx.beginPath();
      ctx.roundRect(i * (barW + gap), mid - h / 2, barW, h, 1);
      ctx.fill();
    }
  }, [peaks]);

  useEffect(() => {
    draw();
    const host = box.current;
    if (!host) return;
    const ro = new ResizeObserver(draw);
    ro.observe(host);
    return () => ro.disconnect();
  }, [draw]);

  useEffect(() => {
    clock.current = { at: performance.now(), pos: position ?? 0 };
  }, [position]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const now = position === null ? null : Math.min(duration, clock.current.pos + (playing ? (performance.now() - clock.current.at) / 1000 : 0));
      if (head.current) {
        head.current.style.left = `${duration > 0 && now !== null ? (now / duration) * 100 : 0}%`;
        head.current.style.opacity = now === null ? "0" : "1";
      }
      if (playing) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [position, playing, duration]);

  const timeAt = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * duration;
  };

  const grab = (kind: Drag["kind"]) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, offset: timeAt(e.clientX) - start };
    setDragging(kind);
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const t = timeAt(e.clientX);
    const len = end - start;
    if (d.kind === "move") {
      const s = snap(Math.min(duration - len, Math.max(0, t - d.offset)));
      onRange(s, Math.min(duration, snap(s + len)));
    } else if (d.kind === "start") {
      onRange(snap(Math.min(end - minLength, Math.max(0, end - maxLength, t))), end);
    } else {
      onRange(start, snap(Math.max(start + minLength, Math.min(duration, start + maxLength, t))));
    }
  };

  const release = () => {
    drag.current = null;
    setDragging(null);
  };

  const pct = (t: number) => `${(duration > 0 ? t / duration : 0) * 100}%`;
  const tick = "h-1.5 w-0.5 rounded-full bg-white";
  const edge = "absolute inset-y-0 flex w-3 cursor-ew-resize touch-none items-center justify-center";

  return (
    <div className="relative pt-[15px] select-none">
      <div
        ref={box}
        onPointerDown={(e) => {
          if (!onSeek || e.button !== 0) return;
          onSeek(timeAt(e.clientX));
        }}
        className={cn("relative h-20 w-full touch-none overflow-hidden rounded-xl border border-white/20 bg-background-secondary", onSeek && "cursor-pointer")}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full" />
        <div className="pointer-events-none absolute inset-y-2 left-0 rounded-[2px] bg-background-secondary/70" style={{ width: pct(start) }} />
        <div className="pointer-events-none absolute inset-y-2 right-0 rounded-[2px] bg-background-secondary/70" style={{ left: pct(end) }} />
        <div ref={head} className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground-primary opacity-0 shadow-[0_0_6px_rgba(0,0,0,0.6)]" />
      </div>
      <div className="pointer-events-none absolute top-[15px] h-20 rounded-[11px] border border-accent-brand bg-white/4" style={{ left: pct(start), width: pct(end - start) }} />
      <div
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        className="group absolute top-0 flex h-3 min-w-9 rounded bg-accent-brand"
        style={{ left: pct(start), width: pct(end - start) }}
      >
        <div role="slider" aria-label="Selection start" aria-valuenow={start} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onPointerDown={grab("start")} className={cn(edge, "left-0")}>
          <span className={tick} />
        </div>
        <div
          aria-label="Move selection"
          onPointerDown={grab("move")}
          className={cn("absolute inset-y-0 right-3 left-3 flex touch-none items-center justify-center gap-0.5 transition-opacity", dragging === "move" ? "cursor-grabbing opacity-100" : "cursor-grab opacity-0 group-hover:opacity-100")}
        >
          <span className={tick} />
          <span className={tick} />
          <span className={tick} />
        </div>
        <div role="slider" aria-label="Selection end" aria-valuenow={end} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onPointerDown={grab("end")} className={cn(edge, "right-0")}>
          <span className={tick} />
        </div>
      </div>
    </div>
  );
}
