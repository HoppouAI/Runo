import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { X } from "lucide-react";
import { voiceRefMaxParts, voiceRefMinPart, voiceRefSeconds, type VoiceRange } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/format";

type Props = {
  peaks: number[];
  duration: number;
  ranges: VoiceRange[];
  onChange: (ranges: VoiceRange[]) => void;
  position: number | null;
  className?: string;
};

type Drag = { kind: "create"; anchor: number } | { kind: "start" | "end" | "move"; index: number; offset: number };

const snap = (t: number) => Math.round(t * 2) / 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function rangesTotal(ranges: VoiceRange[]) {
  return ranges.reduce((sum, r) => sum + (r.end - r.start), 0);
}

export function defaultVoiceRanges(duration: number): VoiceRange[] {
  if (duration <= voiceRefSeconds) return [{ start: 0, end: snap(duration) }];
  const part = voiceRefSeconds / 3;
  const third = snap(duration / 3);
  return [
    { start: 0, end: part },
    { start: third, end: third + part },
    { start: snap(duration - part), end: snap(duration) },
  ];
}

function sortRanges(ranges: VoiceRange[]) {
  return [...ranges].sort((a, b) => a.start - b.start);
}

function readColor(el: HTMLElement, name: string) {
  return getComputedStyle(el).getPropertyValue(name).trim() || "#a3a3a3";
}

export function VoiceRangePicker({ peaks, duration, ranges, onChange, position, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<VoiceRange | null>(null);
  const draftRef = useRef<VoiceRange | null>(null);
  draftRef.current = draft;
  const [width, setWidth] = useState(0);
  const sorted = sortRanges(ranges);
  const total = rangesTotal(sorted);
  const remaining = Math.max(0, voiceRefSeconds - total);
  const full = sorted.length >= voiceRefMaxParts;

  const draw = useCallback(() => {
    const el = canvas.current;
    const host = box.current;
    if (!el || !host) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    setWidth(width);
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.floor(width * dpr);
    el.height = Math.floor(height * dpr);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    const barW = 2;
    const gap = 1;
    const bars = Math.max(1, Math.floor(width / (barW + gap)));
    const dim = readColor(host, "--color-foreground-inactive");
    const brand = readColor(host, "--color-accent-brand");
    const mid = height / 2;
    const picked = draft ? [...sorted, draft] : sorted;
    for (let i = 0; i < bars; i++) {
      const from = Math.floor((i / bars) * peaks.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / bars) * peaks.length));
      let peak = 0;
      for (let p = from; p < to; p++) peak = Math.max(peak, peaks[p] ?? 0);
      const h = Math.max(2, peak * (height - 10));
      const t = (i / bars) * duration;
      const inside = picked.some((r) => t >= r.start && t <= r.end);
      ctx.fillStyle = inside ? brand : dim;
      ctx.globalAlpha = inside ? 1 : 0.55;
      ctx.beginPath();
      ctx.roundRect(i * (barW + gap), mid - h / 2, barW, h, 1);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, [peaks, duration, sorted, draft]);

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
    return clamp((clientX - rect.left) / rect.width, 0, 1) * duration;
  };

  const commit = (next: VoiceRange[]) => onChange(sortRanges(next));

  const onMove = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const t = snap(timeAt(e.clientX));
      if (d.kind === "create") {
        const prevEnd = Math.max(0, ...sorted.filter((r) => r.end <= d.anchor).map((r) => r.end));
        const nextStart = Math.min(duration, ...sorted.filter((r) => r.start >= d.anchor).map((r) => r.start));
        let lo = clamp(Math.min(d.anchor, t), prevEnd, nextStart);
        let hi = clamp(Math.max(d.anchor, t), prevEnd, nextStart);
        if (hi - lo > remaining) {
          if (t >= d.anchor) hi = lo + remaining;
          else lo = hi - remaining;
        }
        setDraft({ start: lo, end: hi });
        return;
      }
      const r = sorted[d.index];
      if (!r) return;
      const prevEnd = sorted[d.index - 1]?.end ?? 0;
      const nextStart = sorted[d.index + 1]?.start ?? duration;
      const others = total - (r.end - r.start);
      const maxLen = voiceRefSeconds - others;
      const next = [...sorted];
      if (d.kind === "start") next[d.index] = { start: clamp(t, Math.max(prevEnd, r.end - maxLen), r.end - voiceRefMinPart), end: r.end };
      else if (d.kind === "end") next[d.index] = { start: r.start, end: clamp(t, r.start + voiceRefMinPart, Math.min(nextStart, r.start + maxLen)) };
      else {
        const len = r.end - r.start;
        const start = clamp(snap(t - d.offset), prevEnd, nextStart - len);
        next[d.index] = { start, end: start + len };
      }
      if (next[d.index]!.start !== r.start || next[d.index]!.end !== r.end) commit(next);
    },
    [sorted, duration, remaining, total],
  );

  useEffect(() => {
    const up = () => {
      const d = drag.current;
      drag.current = null;
      if (d?.kind !== "create") return;
      const cur = draftRef.current;
      setDraft(null);
      if (cur && cur.end - cur.start >= voiceRefMinPart) commit([...sorted, cur]);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", up);
    };
  }, [onMove, sorted]);

  const grab = (d: Drag) => (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = d;
  };

  const startMove = (index: number, r: VoiceRange) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    drag.current = { kind: "move", index, offset: snap(timeAt(e.clientX)) - r.start };
  };

  const startCreate = (e: ReactPointerEvent) => {
    if (e.button !== 0 || full || remaining < voiceRefMinPart) return;
    e.preventDefault();
    drag.current = { kind: "create", anchor: snap(timeAt(e.clientX)) };
  };

  const nudge = (index: number, edge: "start" | "end") => (e: KeyboardEvent) => {
    const step = e.key === "ArrowLeft" ? -0.5 : e.key === "ArrowRight" ? 0.5 : 0;
    if (!step) return;
    e.preventDefault();
    const r = sorted[index];
    if (!r) return;
    const prevEnd = sorted[index - 1]?.end ?? 0;
    const nextStart = sorted[index + 1]?.start ?? duration;
    const maxLen = voiceRefSeconds - (total - (r.end - r.start));
    const next = [...sorted];
    next[index] = edge === "start" ? { start: clamp(r.start + step, Math.max(prevEnd, r.end - maxLen), r.end - voiceRefMinPart), end: r.end } : { start: r.start, end: clamp(r.end + step, r.start + voiceRefMinPart, Math.min(nextStart, r.start + maxLen)) };
    commit(next);
  };

  const remove = (index: number) => commit(sorted.filter((_, i) => i !== index));

  const pct = (t: number) => `${(duration > 0 ? t / duration : 0) * 100}%`;
  const px = (seconds: number) => (duration > 0 ? (seconds / duration) * width : 0);
  const handle = "absolute top-0 bottom-0 z-10 flex w-3 cursor-ew-resize touch-none items-center justify-center outline-none focus-visible:bg-white/10";

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div ref={box} onPointerDown={startCreate} className={cn("relative h-24 w-full touch-none select-none overflow-hidden rounded-xl bg-background-primary", full || remaining < voiceRefMinPart ? "cursor-default" : "cursor-crosshair")}>
        <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" />
        {draft && <div className="pointer-events-none absolute inset-y-0 rounded-md bg-accent-brand/15 ring-1 ring-accent-brand/40 ring-inset" style={{ left: pct(draft.start), width: pct(draft.end - draft.start) }} />}
        {sorted.map((r, i) => (
          <div key={`${r.start}-${r.end}`} className="absolute inset-y-0" style={{ left: pct(r.start), width: pct(r.end - r.start) }}>
            <div onPointerDown={startMove(i, r)} className="absolute inset-0 cursor-grab rounded-md bg-accent-brand/10 ring-1 ring-accent-brand/50 ring-inset active:cursor-grabbing">
              {px(r.end - r.start) > 72 && <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 rounded bg-background-primary/70 px-1 font-mono text-[10px] font-medium text-accent-brand tabular-nums">{(r.end - r.start).toFixed(1)}s</span>}
            </div>
            <div role="slider" aria-label={`Part ${i + 1} start`} aria-valuenow={r.start} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onKeyDown={nudge(i, "start")} onPointerDown={grab({ kind: "start", index: i, offset: 0 })} className={cn(handle, "left-0 -translate-x-1/2")}>
              <span className="h-full w-0.5 rounded-full bg-accent-brand" />
              <span className="absolute top-1/2 h-7 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand shadow-[0_0_0_2px_var(--color-background-primary)]" />
            </div>
            <div role="slider" aria-label={`Part ${i + 1} end`} aria-valuenow={r.end} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onKeyDown={nudge(i, "end")} onPointerDown={grab({ kind: "end", index: i, offset: 0 })} className={cn(handle, "right-0 translate-x-1/2")}>
              <span className="h-full w-0.5 rounded-full bg-accent-brand" />
              <span className="absolute top-1/2 h-7 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand shadow-[0_0_0_2px_var(--color-background-primary)]" />
            </div>
          </div>
        ))}
        {position !== null && <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-foreground-primary" style={{ left: pct(position) }} />}
      </div>
      <div className="flex items-center justify-between gap-3 font-mono text-[10px] text-foreground-tertiary tabular-nums">
        <span>0:00</span>
        <span className="flex flex-1 items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-background-glass-thick">
            <span className={cn("block h-full rounded-full transition-[width]", remaining < voiceRefMinPart ? "bg-accent-brand" : "bg-accent-brand/70")} style={{ width: `${Math.min(100, (total / voiceRefSeconds) * 100)}%` }} />
          </span>
          <span className={cn(remaining < voiceRefMinPart ? "text-accent-brand" : "text-foreground-secondary")}>
            {total.toFixed(1)}s of {voiceRefSeconds}s
          </span>
        </span>
        <span>{formatDuration(duration)}</span>
      </div>
      {sorted.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {sorted.map((r, i) => (
            <span key={`${r.start}-${r.end}`} className="flex h-7 items-center gap-1.5 rounded-full bg-background-glass-thick pr-1 pl-2.5 font-mono text-[11px] text-foreground-secondary tabular-nums">
              <span className="size-1.5 rounded-full bg-accent-brand" />
              {formatDuration(r.start)} to {formatDuration(r.end)}
              <button type="button" aria-label={`Remove part ${i + 1}`} onClick={() => remove(i)} className="flex size-5 items-center justify-center rounded-full text-foreground-tertiary transition-colors hover:bg-background-glass-thick hover:text-foreground-primary">
                <X size={11} strokeWidth={2.5} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
