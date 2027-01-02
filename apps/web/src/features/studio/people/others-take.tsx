import { useEffect, useRef } from "react";
import { useFrame } from "../frames";
import { secondsPerBeat, tint } from "../model";
import { useStudio } from "../studio-store";
import { drawLiveNotes } from "../timeline/note-strip";
import { fitCanvas, useView } from "../timeline/view";
import { takeLanded, useTakes, type OthersTake } from "./live";
import { useHere } from "./use-people";

const drop = (id: string) => useTakes.setState((s) => ({ takes: s.takes.filter((t) => t.id !== id) }));

function Take({ take, height, color, pxPerBeat }: { take: OthersTake; height: number; color: string; pxPerBeat: number }) {
  const name = useHere((s) => s.here.find((h) => h.clientId === take.clientId)?.name ?? "");
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef({ seconds: 0, at: 0 });
  const landed = useStudio(() => takeLanded(take));
  useEffect(() => {
    if (landed) drop(take.id);
  }, [landed, take.id]);
  useFrame(() => {
    const now = performance.now();
    const spb = secondsPerBeat(useStudio.getState().doc.bpm);
    const have = take.beats === undefined ? take.levels.length * take.step : take.beats * spb;
    const last = shown.current;
    const seconds = Math.min(have, Math.max(have - 0.8, last.seconds + (last.at ? (now - last.at) / 1000 : 0)));
    shown.current = { seconds, at: now };
    if (!box.current || !canvas.current) return;
    const perSecond = pxPerBeat / spb;
    const width = Math.max(2, seconds * perSecond);
    box.current.style.width = `${width}px`;
    const view = useView.getState();
    const left = Math.min(width, Math.max(0, view.left - take.start * pxPerBeat));
    const wide = Math.max(1, Math.min(width - left, view.width));
    const tall = height - 20;
    canvas.current.style.left = `${left}px`;
    const g = fitCanvas(canvas.current, wide, tall);
    if (!g) return;
    if (take.beats !== undefined) return drawLiveNotes(g, take.notes, take.start, left, pxPerBeat, wide, tall, tint(color, 0.4));
    g.fillStyle = tint(color, 0.4);
    for (let x = 0; x < wide; x++) {
      const from = Math.floor((x + left) / perSecond / take.step);
      const to = Math.max(from + 1, Math.ceil((x + 1 + left) / perSecond / take.step));
      let top = 0;
      for (let i = from; i < to; i++) top = Math.max(top, take.levels[i] ?? 0);
      const size = Math.max(1, (top / 100) * tall * 0.94);
      g.fillRect(x, (tall - size) / 2, 1, size);
    }
  });
  return (
    <div ref={box} data-others-take={take.clientId} className="pointer-events-none absolute top-0.5 z-2 rounded-md bg-accent-error/25 outline-1 outline-accent-error" style={{ left: take.start * pxPerBeat, height: height - 4 }}>
      <canvas ref={canvas} className="absolute top-3" />
      <span className="absolute top-0.5 left-1 flex items-center gap-1 text-[10px] leading-3.5 font-semibold whitespace-nowrap text-foreground-primary">
        <span className={take.done ? "size-1.5 rounded-full bg-accent-error" : "size-1.5 animate-pulse rounded-full bg-accent-error"} />
        {take.done ? "Saving" : "Recording"}: {name}
      </span>
    </div>
  );
}

export function OthersTakes({ trackId, height, color, pxPerBeat }: { trackId: string; height: number; color: string; pxPerBeat: number }) {
  const takes = useTakes((s) => s.takes);
  return takes.filter((t) => t.trackId === trackId).map((t) => <Take key={t.id} take={t} height={height} color={color} pxPerBeat={pxPerBeat} />);
}
