import { useEffect, useRef, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { snapBeat } from "../actions";
import { player } from "../engine/player";
import { dragPointer } from "../frames";
import { useStudio } from "../studio-store";
import { beatAtPointer, fitCanvas, labelStep, rulerHeight, useView } from "./view";

export function drawRuler(g: CanvasRenderingContext2D, left: number, width: number, height: number, pxPerBeat: number, beatsPerBar: number) {
  const barPx = pxPerBeat * beatsPerBar;
  const step = labelStep(pxPerBeat, beatsPerBar);
  g.font = "11px 'JetBrains Mono Variable', monospace";
  g.textBaseline = "middle";
  const first = Math.max(0, Math.floor(left / barPx / step) * step);
  for (let bar = first; bar * barPx < left + width; bar += step) {
    const x = Math.round(bar * barPx - left) + 0.5;
    g.strokeStyle = "rgba(255,248,235,0.28)";
    g.beginPath();
    g.moveTo(x, height * 0.35);
    g.lineTo(x, height);
    g.stroke();
    g.fillStyle = "rgba(255,248,235,0.72)";
    g.fillText(String(bar + 1), x + 5, height * 0.55);
    if (step > 1) continue;
    for (let beat = 1; beat < beatsPerBar && pxPerBeat > 9; beat++) {
      const bx = Math.round(bar * barPx + beat * pxPerBeat - left) + 0.5;
      g.strokeStyle = "rgba(255,248,235,0.13)";
      g.beginPath();
      g.moveTo(bx, height * 0.72);
      g.lineTo(bx, height);
      g.stroke();
      if (pxPerBeat < 46) continue;
      g.fillStyle = "rgba(255,248,235,0.4)";
      g.fillText(`${bar + 1}.${beat + 1}`, bx + 4, height * 0.6);
    }
  }
}

export function Ruler() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { left, width } = useView();
  const pxPerBeat = useStudio((s) => s.pxPerBeat);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);
  const cycle = useStudio((s) => s.doc.cycle);

  useEffect(() => {
    const g = canvas.current && fitCanvas(canvas.current, width, rulerHeight);
    if (g) drawRuler(g, left, width, rulerHeight, pxPerBeat, beatsPerBar);
  }, [left, width, pxPerBeat, beatsPerBar]);

  const setCycle = (start: number, end: number, on = true) => useStudio.getState().edit((doc) => ({ ...doc, cycle: { on, start: Math.max(0, Math.min(start, end)), end: Math.max(start, end) } }), "!cycle");

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const beat = beatAtPointer(e.clientX, pxPerBeat);
    if (e.clientY - box.top > rulerHeight * 0.45) {
      const to = (x: number, free: boolean) => player.seek(snapBeat(beatAtPointer(x, pxPerBeat), free));
      to(e.clientX, e.ctrlKey);
      if (!player.playing) dragPointer(e, (_dx, _dy, event) => to(event.clientX, event.ctrlKey));
      return;
    }
    useStudio.setState({ mergeKey: "" });
    const span = cycle.end - cycle.start;
    const near = 7 / pxPerBeat;
    if (cycle.on && Math.abs(beat - cycle.start) < near) return dragPointer(e, (_dx, _dy, event) => setCycle(snapBeat(beatAtPointer(event.clientX, pxPerBeat), event.ctrlKey), cycle.end));
    if (cycle.on && Math.abs(beat - cycle.end) < near) return dragPointer(e, (_dx, _dy, event) => setCycle(cycle.start, snapBeat(beatAtPointer(event.clientX, pxPerBeat), event.ctrlKey)));
    if (cycle.on && beat > cycle.start && beat < cycle.end) {
      return dragPointer(
        e,
        (dx, _dy, event) => {
          const start = Math.max(0, snapBeat(cycle.start + dx / pxPerBeat, event.ctrlKey));
          setCycle(start, start + span);
        },
        (moved) => !moved && setCycle(cycle.start, cycle.end, false),
      );
    }
    const from = snapBeat(beat);
    dragPointer(
      e,
      (_dx, _dy, event) => setCycle(from, snapBeat(beatAtPointer(event.clientX, pxPerBeat), event.ctrlKey)),
      (moved) => {
        const bar = Math.floor(beat / beatsPerBar) * beatsPerBar;
        if (!moved) setCycle(bar, bar + beatsPerBar);
      },
    );
  };

  return (
    <div className="relative min-w-0 flex-1 cursor-pointer touch-none bg-background-secondary" style={{ height: rulerHeight }} onPointerDown={down} title="Top half sets the cycle, bottom half moves the playhead">
      <canvas ref={canvas} className="pointer-events-none absolute top-0" style={{ left }} />
      <div
        className={cn("pointer-events-none absolute top-0 h-[45%] rounded-sm", cycle.on ? "bg-accent-brand/85" : "bg-foreground-inactive/35")}
        style={{ left: cycle.start * pxPerBeat, width: Math.max(0, (cycle.end - cycle.start) * pxPerBeat) }}
      />
    </div>
  );
}
