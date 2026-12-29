import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";
import { MousePointer2, Music, Repeat } from "lucide-react";
import { create } from "zustand";
import { ContextMenu, ContextMenuPopup } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { currentGrid, snapBeat, toggleCycle } from "../actions";
import { player } from "../engine/player";
import { dragScroll } from "../frames";
import { docLength, regionEnd } from "../model";
import { useStudio } from "../studio-store";
import { beatAtPointer, headWidth, loopHeight, useView } from "./view";

type Range = { on: boolean; start: number; end: number };
const useDraft = create<{ range: Range | null }>(() => ({ range: null }));

function useLoop() {
  const saved = useStudio((s) => s.doc.cycle);
  const draft = useDraft((s) => s.range);
  return { ...(draft ?? saved), dragging: draft !== null };
}

const keep = (range: Range) => useStudio.getState().edit((doc) => ({ ...doc, cycle: range }));

function place(beat: number, beatsPerBar: number) {
  const bar = Math.floor(beat / beatsPerBar + 1e-6);
  const inside = Math.max(0, beat - bar * beatsPerBar);
  return inside < 0.005 ? `${bar + 1}` : `${bar + 1}.${+(inside + 1).toFixed(2)}`;
}

function lengthText(beats: number, beatsPerBar: number) {
  const bars = beats / beatsPerBar;
  if (Math.abs(bars - Math.round(bars)) < 0.002 && bars > 0.5) return `${Math.round(bars)} ${Math.round(bars) === 1 ? "bar" : "bars"}`;
  return bars > 1 ? `${+bars.toFixed(2)} bars` : `${+beats.toFixed(2)} ${Math.abs(beats - 1) < 0.005 ? "beat" : "beats"}`;
}

function drag(e: PointerEvent, shape: (beat: number, free: boolean) => Range, still?: () => void) {
  const { scroller } = useView.getState();
  if (e.button !== 0 || !scroller) return;
  e.preventDefault();
  e.stopPropagation();
  const { pxPerBeat } = useStudio.getState();
  dragScroll(
    e,
    scroller,
    { left: headWidth, top: 0, sideways: true, upright: false },
    (event) => useDraft.setState({ range: shape(beatAtPointer(event.clientX, pxPerBeat), event.ctrlKey) }),
    (moved) => {
      const { range } = useDraft.getState();
      useDraft.setState({ range: null });
      if (!moved) return still?.();
      const { cycle } = useStudio.getState().doc;
      if (range && (range.start !== cycle.start || range.end !== cycle.end || range.on !== cycle.on)) keep(range);
    },
  );
}

const shortest = (free: boolean) => (useStudio.getState().snap && !free ? currentGrid() : 0.125);

function Grip({ side, on, onPointerDown }: { side: "left" | "right"; on: boolean; onPointerDown: (e: PointerEvent) => void }) {
  return (
    <span onPointerDown={onPointerDown} title={side === "left" ? "Drag to move the start" : "Drag to move the end"} className={cn("group/grip absolute inset-y-0 z-1 flex w-3 cursor-ew-resize items-center justify-center", side === "left" ? "-left-1" : "-right-1")}>
      <span className={cn("h-2.5 w-0.75 rounded-full transition-all group-hover/grip:h-3.5", on ? "bg-ink-50/60 group-hover/grip:bg-ink-50" : "bg-foreground-tertiary group-hover/grip:bg-foreground-primary")} />
    </span>
  );
}

function loopMenu() {
  const { doc, regionIds } = useStudio.getState();
  const picked = doc.tracks.flatMap((t) => t.regions.filter((r) => regionIds.includes(r.id)));
  const whole = docLength(doc);
  return [
    { label: doc.cycle.on ? "Turn Loop Off" : "Turn Loop On", icon: <Repeat />, onClick: toggleCycle },
    { type: "separator" as const },
    { label: "Loop Selected Regions", icon: <MousePointer2 />, disabled: picked.length === 0, onClick: () => keep({ on: true, start: Math.min(...picked.map((r) => r.start)), end: Math.max(...picked.map(regionEnd)) }) },
    { label: "Loop Whole Song", icon: <Music />, disabled: whole <= 0, onClick: () => keep({ on: true, start: 0, end: Math.ceil(whole / doc.beatsPerBar - 1e-6) * doc.beatsPerBar }) },
  ];
}

export function LoopBar({ pxPerBeat, beatsPerBar }: { pxPerBeat: number; beatsPerBar: number }) {
  const { on, start, end, dragging } = useLoop();
  const [menu, setMenu] = useState(loopMenu);
  const width = (end - start) * pxPerBeat;
  useEffect(() => () => useDraft.setState({ range: null }), []);

  const draw = (e: PointerEvent<HTMLDivElement>) => {
    const from = snapBeat(beatAtPointer(e.clientX, pxPerBeat), e.ctrlKey);
    drag(
      e,
      (beat, free) => {
        const to = snapBeat(beat, free);
        const least = shortest(free);
        if (beat >= from) return { on: true, start: from, end: Math.max(to, from + least) };
        const first = Math.max(0, Math.min(to, from - least));
        return { on: true, start: first, end: Math.max(from, first + least) };
      },
      () => player.seek(from),
    );
  };
  const move = (e: PointerEvent) => {
    const grabbed = beatAtPointer(e.clientX, pxPerBeat) - start;
    drag(
      e,
      (beat, free) => {
        const first = Math.max(0, snapBeat(beat - grabbed, free));
        return { on, start: first, end: first + end - start };
      },
      toggleCycle,
    );
  };
  const trimStart = (e: PointerEvent) => drag(e, (beat, free) => ({ on, end, start: Math.max(0, Math.min(snapBeat(beat, free), end - shortest(free))) }));
  const trimEnd = (e: PointerEvent) => drag(e, (beat, free) => ({ on, start, end: Math.max(snapBeat(beat, free), start + shortest(free)) }));

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        render={<div onPointerDown={draw} onContextMenu={() => setMenu(loopMenu())} title={dragging ? undefined : "Drag to draw a loop"} className="absolute inset-x-0 top-0 cursor-crosshair touch-none border-b border-border-primary bg-background-base/50" style={{ height: loopHeight }} />}
      >
        {width > 0.5 && (
          <div
            data-loop
            onPointerDown={move}
            title={dragging ? undefined : `Loop ${on ? "on" : "off"}. Click to turn it ${on ? "off" : "on"}, drag to move it`}
            className={cn("absolute inset-y-0.5 flex touch-none items-center rounded-[5px] transition-colors", dragging ? "cursor-grabbing" : "cursor-grab", on ? "bg-accent-brand text-ink-50 hover:brightness-110" : "bg-foreground-inactive/25 text-foreground-tertiary hover:bg-foreground-inactive/40")}
            style={{ left: start * pxPerBeat, width: Math.max(4, width) }}
          >
            <Grip side="left" on={on} onPointerDown={trimStart} />
            <Grip side="right" on={on} onPointerDown={trimEnd} />
            {width > 34 && (
              <span className="pointer-events-none sticky left-0 flex min-w-0 items-center gap-1.5 overflow-hidden px-3 text-[10.5px] leading-none font-semibold whitespace-nowrap" style={{ left: headWidth }}>
                <Repeat size={10} strokeWidth={2.75} className="shrink-0" />
                {width > 86 && lengthText(end - start, beatsPerBar)}
              </span>
            )}
            {dragging && (
              <span className="pointer-events-none absolute top-full left-1/2 z-2 mt-1.5 -translate-x-1/2 rounded-md bg-foreground-primary px-2 py-1 text-[11px] leading-none font-semibold whitespace-nowrap text-ink-50 shadow-card">
                Bar {place(start, beatsPerBar)} to {place(end, beatsPerBar)}, {lengthText(end - start, beatsPerBar)}
              </span>
            )}
          </div>
        )}
      </ContextMenu.Trigger>
      <ContextMenuPopup items={menu} />
    </ContextMenu.Root>
  );
}

export function LoopShade({ pxPerBeat, style }: { pxPerBeat: number; style: CSSProperties }) {
  const { on, start, end, dragging } = useLoop();
  if (!on && !dragging) return null;
  return <div className="pointer-events-none absolute z-3 border-x border-accent-brand/50 bg-accent-brand/6" style={{ ...style, left: headWidth + start * pxPerBeat, width: (end - start) * pxPerBeat }} />;
}
