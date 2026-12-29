import { useEffect, useRef, type PointerEvent } from "react";
import { snapBeat } from "../actions";
import { player } from "../engine/player";
import { dragPointer, useFrame } from "../frames";
import { useStudio } from "../studio-store";
import { LoopBar } from "./loop-bar";
import { beatAtPointer, fitCanvas, labelStep, loopHeight, rulerHeight, useView } from "./view";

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

function PlayheadGrip() {
  const grip = useRef<HTMLSpanElement>(null);
  const last = useRef(-1);
  useFrame(() => {
    const x = player.position() * useStudio.getState().pxPerBeat;
    if (Math.abs(x - last.current) < 0.05 || !grip.current) return;
    last.current = x;
    grip.current.style.transform = `translateX(${x}px)`;
  });
  return (
    <span ref={grip} className="pointer-events-none absolute inset-y-0 left-0 w-px bg-foreground-primary">
      <span className="absolute -left-[5px] bottom-0 h-3 w-[11px] rounded-t-[3px] bg-foreground-primary" style={{ clipPath: "polygon(0 0, 100% 0, 100% 45%, 50% 100%, 0 45%)" }} />
    </span>
  );
}

export function Ruler() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { left, width } = useView();
  const pxPerBeat = useStudio((s) => s.pxPerBeat);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);

  useEffect(() => {
    const g = canvas.current && fitCanvas(canvas.current, width, rulerHeight - loopHeight);
    if (g) drawRuler(g, left, width, rulerHeight - loopHeight, pxPerBeat, beatsPerBar);
  }, [left, width, pxPerBeat, beatsPerBar]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const to = (x: number, free: boolean) => player.seek(snapBeat(beatAtPointer(x, pxPerBeat), free));
    to(e.clientX, e.ctrlKey);
    if (!player.playing) dragPointer(e, (_dx, _dy, event) => to(event.clientX, event.ctrlKey));
  };

  return (
    <div data-spot="ruler" data-beats="1" className="relative min-w-0 flex-1 bg-background-secondary" style={{ height: rulerHeight }}>
      <div className="absolute inset-x-0 bottom-0 cursor-pointer touch-none" style={{ top: loopHeight }} onPointerDown={down} title="Click to move the playhead">
        <canvas ref={canvas} className="pointer-events-none absolute top-0" style={{ left }} />
        <PlayheadGrip />
      </div>
      <LoopBar pxPerBeat={pxPerBeat} beatsPerBar={beatsPerBar} />
    </div>
  );
}
