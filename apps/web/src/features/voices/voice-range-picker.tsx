import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ListMusic, Maximize2, Pause, Play, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { voiceRefMaxParts, voiceRefMaxSeconds, voiceRefMinPart, voiceRefSeconds, type VoiceRange } from "@opensuno/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { ClipPlayer } from "./use-clip-player";
import { canAddPart, clamp, clampView, draftFrom, formatClock, maxZoom, moveRange, rangesTotal, snap, sortRanges, trimRange, windowOf, zoomAround, type View } from "./voice-range-math";
import { Overview, TimeRuler, WaveformCanvas } from "./voice-waveform";

type Props = {
  peaks: number[];
  overviewPeaks: number[];
  duration: number;
  ranges: VoiceRange[];
  onChange: (ranges: VoiceRange[]) => void;
  onAuto: () => void;
  player: ClipPlayer;
  className?: string;
};

type Drag = { kind: "pending"; anchor: number; x: number } | { kind: "create"; anchor: number } | { kind: "start" | "end" | "move"; index: number; offset: number };

const dragThreshold = 4;
const handle = "absolute top-0 bottom-0 z-10 flex w-3 cursor-ew-resize touch-none items-center justify-center outline-none focus-visible:bg-white/10";

function Handle({ label, value, duration, side, onKeyDown, onPointerDown }: { label: string; value: number; duration: number; side: "start" | "end"; onKeyDown: (e: KeyboardEvent) => void; onPointerDown: (e: ReactPointerEvent) => void }) {
  return (
    <div role="slider" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={duration} tabIndex={0} onKeyDown={onKeyDown} onPointerDown={onPointerDown} className={cn(handle, side === "start" ? "left-0 -translate-x-1/2" : "right-0 translate-x-1/2")}>
      <span className="h-full w-0.5 rounded-full bg-accent-brand" />
      <span className="absolute top-1/2 h-7 w-1.5 -translate-y-1/2 rounded-full bg-accent-brand shadow-[0_0_0_2px_var(--color-background-primary)]" />
    </div>
  );
}

export function VoiceRangePicker({ peaks, overviewPeaks, duration, ranges, onChange, onAuto, player, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<VoiceRange | null>(null);
  const draftRef = useRef<VoiceRange | null>(null);
  draftRef.current = draft;
  const [width, setWidth] = useState(0);
  const [view, setViewState] = useState<View>({ zoom: 1, start: 0 });
  const sorted = sortRanges(ranges);
  const total = rangesTotal(sorted);
  const addable = canAddPart(sorted);
  const span = windowOf(duration, view.zoom);
  const from = view.start;
  const to = from + span;
  const zoomed = view.zoom > 1.001;
  const atMax = view.zoom >= maxZoom(duration) - 0.001;

  const setView = useCallback((next: View) => setViewState(clampView(next, duration)), [duration]);
  const scrollTo = useCallback((start: number) => setViewState((v) => clampView({ zoom: v.zoom, start }, duration)), [duration]);

  useEffect(() => {
    if (!player.playing) return;
    if (player.position < from || player.position > to) scrollTo(player.position - span * 0.1);
  }, [player.playing, player.position, from, to, span, scrollTo]);

  const timeAt = useCallback(
    (clientX: number) => {
      const host = box.current;
      if (!host) return 0;
      const rect = host.getBoundingClientRect();
      return clamp(from + clamp((clientX - rect.left) / rect.width, 0, 1) * span, 0, duration);
    },
    [from, span, duration],
  );

  const commit = (next: VoiceRange[]) => onChange(sortRanges(next));

  const onMove = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      let cur: Drag = d;
      if (cur.kind === "pending") {
        if (Math.abs(e.clientX - cur.x) < dragThreshold || !addable) return;
        cur = { kind: "create", anchor: cur.anchor };
        drag.current = cur;
      }
      const t = snap(timeAt(e.clientX));
      if (cur.kind === "create") {
        setDraft(draftFrom(sorted, cur.anchor, t, duration));
        return;
      }
      const r = sorted[cur.index];
      if (!r) return;
      const next = cur.kind === "move" ? moveRange(sorted, cur.index, t - cur.offset, duration) : trimRange(sorted, cur.index, cur.kind, t, duration);
      const changed = next[cur.index];
      if (changed && (changed.start !== r.start || changed.end !== r.end)) commit(next);
    },
    [sorted, duration, addable, timeAt],
  );

  useEffect(() => {
    const up = () => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      if (d.kind === "pending") {
        if (player.playing) player.playFrom(d.anchor);
        else player.seek(d.anchor);
        return;
      }
      if (d.kind !== "create") return;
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
  }, [onMove, sorted, player]);

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setViewState((v) => zoomAround(v, Math.exp(-e.deltaY / 240), timeAt(e.clientX), duration));
      } else if (view.zoom > 1.001) {
        e.preventDefault();
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        scrollTo(from + (delta / Math.max(1, width)) * span);
      }
    };
    host.addEventListener("wheel", wheel, { passive: false });
    return () => host.removeEventListener("wheel", wheel);
  }, [timeAt, duration, view.zoom, from, span, width, scrollTo]);

  const grab = (d: Drag) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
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

  const startPending = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag.current = { kind: "pending", anchor: snap(timeAt(e.clientX)), x: e.clientX };
  };

  const nudge = (index: number, edge: "start" | "end") => (e: KeyboardEvent) => {
    const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    const r = sorted[index];
    if (!r) return;
    commit(trimRange(sorted, index, edge, snap(r[edge] + dir * (e.shiftKey ? 1 : 0.1)), duration));
  };

  const zoomBy = (factor: number) => {
    const focus = player.position >= from && player.position <= to ? player.position : from + span / 2;
    setView(zoomAround(view, factor, focus, duration));
  };

  const seekOrPlay = (t: number) => (player.playing ? player.playFrom(t) : player.seek(t));
  const pct = (t: number) => `${((t - from) / span) * 100}%`;
  const widthPct = (r: VoiceRange) => `${((r.end - r.start) / span) * 100}%`;
  const visible = draft ? [...sorted, draft] : sorted;
  const overRecommended = total > voiceRefSeconds + 0.01;
  const atCap = total >= voiceRefMaxSeconds - 0.01;
  const inPart = (r: VoiceRange) => player.playing && player.position >= r.start - 0.05 && player.position < r.end;
  const budgetText = atCap ? `${voiceRefMaxSeconds}s is the most the engine takes` : overRecommended ? `over the ${voiceRefSeconds}s sweet spot, ${voiceRefMaxSeconds}s allowed` : `${voiceRefSeconds}s recommended`;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="icon-sm" aria-label={player.playing ? "Pause" : "Play from the marker"} onClick={player.toggle}>
          {player.playing ? <Pause size={15} fill="currentColor" strokeWidth={0} /> : <Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
        </Button>
        <Button variant="standard" size="sm" onClick={() => player.playParts(sorted)} disabled={sorted.length === 0} title="Hear only the picked parts, back to back">
          <ListMusic size={14} strokeWidth={2} />
          Play picked
        </Button>
        <span className="font-mono text-xs text-foreground-secondary tabular-nums">
          {formatClock(player.position, true)} <span className="text-foreground-inactive">/ {formatClock(duration)}</span>
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="standard" size="sm" onClick={onAuto} title="Three ten second parts spread over the song">
            <RotateCcw size={14} strokeWidth={2} />
            Auto pick
          </Button>
          <span className="mx-1 h-5 w-px bg-border-primary" />
          <Button variant="tertiary" size="icon-xs" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.6)} disabled={!zoomed}>
            <ZoomOut size={15} strokeWidth={1.75} />
          </Button>
          <span className="min-w-9 text-center font-mono text-[11px] text-foreground-tertiary tabular-nums">{zoomed ? `${view.zoom.toFixed(view.zoom < 10 ? 1 : 0)}x` : "1x"}</span>
          <Button variant="tertiary" size="icon-xs" aria-label="Zoom in" onClick={() => zoomBy(1.6)} disabled={atMax}>
            <ZoomIn size={15} strokeWidth={1.75} />
          </Button>
          <Button variant="tertiary" size="icon-xs" aria-label="Show the whole song" onClick={() => setView({ zoom: 1, start: 0 })} disabled={!zoomed}>
            <Maximize2 size={14} strokeWidth={1.75} />
          </Button>
        </div>
      </div>

      <div ref={box} onPointerDown={startPending} className={cn("relative h-28 w-full touch-none select-none overflow-hidden rounded-xl bg-background-primary", addable ? "cursor-crosshair" : "cursor-text")}>
        <WaveformCanvas peaks={peaks} duration={duration} from={from} to={to} ranges={visible} onWidth={setWidth} />
        {draft && <div className="pointer-events-none absolute inset-y-0 rounded-md bg-accent-brand/15 ring-1 ring-accent-brand/40 ring-inset" style={{ left: pct(draft.start), width: widthPct(draft) }} />}
        {sorted.map((r, i) =>
          r.end < from || r.start > to ? null : (
            <div key={`${r.start}-${r.end}`} className="absolute inset-y-0" style={{ left: pct(r.start), width: widthPct(r) }}>
              <div onPointerDown={startMove(i, r)} onDoubleClick={() => player.playRange(r)} title="Drag to move, double click to hear this part" className={cn("absolute inset-0 cursor-grab rounded-md bg-accent-brand/10 ring-1 ring-inset active:cursor-grabbing", inPart(r) ? "ring-accent-brand" : "ring-accent-brand/50")}>
                {((r.end - r.start) / span) * width > 72 && <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 rounded bg-background-primary/70 px-1 font-mono text-[10px] font-medium text-accent-brand tabular-nums">{(r.end - r.start).toFixed(1)}s</span>}
              </div>
              <Handle label={`Part ${i + 1} start`} value={r.start} duration={duration} side="start" onKeyDown={nudge(i, "start")} onPointerDown={grab({ kind: "start", index: i, offset: 0 })} />
              <Handle label={`Part ${i + 1} end`} value={r.end} duration={duration} side="end" onKeyDown={nudge(i, "end")} onPointerDown={grab({ kind: "end", index: i, offset: 0 })} />
            </div>
          ),
        )}
        {player.position >= from && player.position <= to && (
          <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-foreground-primary" style={{ left: pct(player.position) }}>
            <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 rounded-b-sm bg-foreground-primary" />
          </div>
        )}
      </div>
      <TimeRuler from={from} to={to} width={width} />
      <Overview peaks={overviewPeaks} duration={duration} ranges={visible} from={from} to={to} position={player.position} onScroll={scrollTo} onSeek={seekOrPlay} />

      <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
        <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-background-glass-thick">
          <span className={cn("block h-full rounded-full transition-[width]", overRecommended ? "bg-accent-warning" : "bg-accent-brand")} style={{ width: `${Math.min(100, (total / voiceRefMaxSeconds) * 100)}%` }} />
          <span className="absolute inset-y-0 w-px bg-foreground-primary/60" style={{ left: `${(voiceRefSeconds / voiceRefMaxSeconds) * 100}%` }} />
        </span>
        <span className={overRecommended ? "text-accent-warning" : "text-foreground-secondary"}>
          {total.toFixed(1)}s picked, {budgetText}
        </span>
      </div>

      {sorted.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {sorted.map((r, i) => (
            <span key={`${r.start}-${r.end}`} className={cn("flex h-7 items-center gap-1 rounded-full bg-background-glass-thick px-1 font-mono text-[11px] text-foreground-secondary tabular-nums ring-1 ring-inset", inPart(r) ? "ring-accent-brand/70" : "ring-transparent")}>
              <button type="button" aria-label={inPart(r) ? `Pause part ${i + 1}` : `Play part ${i + 1}`} onClick={() => (inPart(r) ? player.pause() : player.playRange(r))} className="flex size-5 items-center justify-center rounded-full text-accent-brand transition-colors hover:bg-background-glass-thick">
                {inPart(r) ? <Pause size={10} fill="currentColor" strokeWidth={0} /> : <Play size={10} fill="currentColor" strokeWidth={0} className="ml-px" />}
              </button>
              {formatClock(r.start, true)} to {formatClock(r.end, true)}
              <span className="text-foreground-inactive">{(r.end - r.start).toFixed(1)}s</span>
              <button type="button" aria-label={`Remove part ${i + 1}`} onClick={() => commit(sorted.filter((_, j) => j !== i))} className="flex size-5 items-center justify-center rounded-full text-foreground-tertiary transition-colors hover:bg-background-glass-thick hover:text-foreground-primary">
                <X size={11} strokeWidth={2.5} />
              </button>
            </span>
          ))}
          {sorted.length < voiceRefMaxParts && <span className="text-[11px] text-foreground-inactive">{addable ? "Drag on the waveform for another part" : `${voiceRefMaxSeconds}s used up`}</span>}
        </div>
      )}
    </div>
  );
}
