import type { StudioLiveNote } from "@runo/shared";

export function noteStrip(g: CanvasRenderingContext2D, pitches: number[], width: number, height: number) {
  const low = Math.min(...pitches, 127);
  const high = Math.max(...pitches, 0);
  const middle = (low + high) / 2;
  const range = Math.max(12, high - low + 2);
  const h = Math.max(1.5, Math.min(6, height / range));
  return (x: number, pitch: number, wide: number) => {
    if (x <= width) g.fillRect(x, height / 2 - ((pitch - middle) / range) * (height - h) - h / 2, Math.max(1.5, wide - 1), h);
  };
}

export function drawLiveNotes(g: CanvasRenderingContext2D, notes: StudioLiveNote[], start: number, left: number, pxPerBeat: number, width: number, height: number, color: string) {
  if (notes.length === 0) return;
  g.fillStyle = color;
  const draw = noteStrip(g, notes.map((n) => n.pitch), width, height);
  for (const n of notes) draw((n.start - start) * pxPerBeat - left, n.pitch, n.length * pxPerBeat);
}
