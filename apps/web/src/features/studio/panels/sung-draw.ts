import type { StudioSungNote } from "@runo/shared";
import type { VoiceReading } from "../engine/voice-read";
import { shapeCurve } from "../engine/voice-render";
import { endOf, follows, lanesOf, lengthOf, placeOf, retimed } from "../engine/voice-time";
import { noteName } from "../model";
import { highest, lowest } from "../sung-edits";

export const keysWidth = 46;
export const topHeight = 22;

const black = (p: number) => [1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12);
const font = "600 10px 'Hanken Grotesk Variable', sans-serif";

export type SungView = { width: number; height: number; row: number; top: number; xOf: (seconds: number) => number; semitones: number };

export const rowY = (v: Pick<SungView, "row" | "top">, pitch: number) => topHeight + (highest + 0.5 - pitch) * v.row - v.top;
export const pitchAt = (v: Pick<SungView, "row" | "top">, y: number) => highest + 0.5 - (y - topHeight + v.top) / v.row;

export function drawRows(g: CanvasRenderingContext2D, k: CanvasRenderingContext2D, v: SungView, inKey: Set<number> | null) {
  for (let p = Math.min(highest, Math.ceil(pitchAt(v, topHeight))); p >= Math.max(lowest, Math.floor(pitchAt(v, v.height))); p--) {
    const y = rowY(v, p + 0.5);
    const pc = ((p % 12) + 12) % 12;
    g.fillStyle = inKey ? (inKey.has(pc) ? "#201e22" : "#151417") : black(p) ? "#171619" : "#201e22";
    g.fillRect(0, y, v.width, v.row - 0.5);
    if (pc === 0) {
      g.fillStyle = "rgba(255,248,235,0.16)";
      g.fillRect(0, y + v.row - 1, v.width, 1);
    }
    k.fillStyle = black(p) ? "#242226" : "#e1dcd4";
    k.fillRect(0, y, black(p) ? keysWidth * 0.66 : keysWidth - 1, v.row - 0.5);
    if (v.row < 11 && pc !== 0) continue;
    if (v.row < 8) continue;
    k.fillStyle = black(p) ? "#bdb8b0" : "#37353a";
    k.font = font;
    k.textBaseline = "middle";
    k.fillText(noteName(p), 4, y + v.row / 2);
  }
}

function blob(g: CanvasRenderingContext2D, v: SungView, reading: VoiceReading, note: StudioSungNote, loudest: number, y: number) {
  const a = Math.round(note.start / reading.step);
  const b = Math.max(a + 1, Math.round(note.end / reading.step));
  const xs: number[] = [];
  const hs: number[] = [];
  const steps = Math.max(2, Math.min(b - a, Math.ceil(Math.abs(v.xOf(endOf(note)) - v.xOf(placeOf(note))) / 2)));
  for (let i = 0; i <= steps; i++) {
    const from = a + ((b - a) * i) / steps;
    let level = 0;
    for (let f = Math.floor(from) - 2; f <= from + 2; f++) level += (reading.level[Math.max(a, Math.min(b - 1, f))] ?? 0) / 5;
    const edge = Math.min(1, Math.min(i, steps - i) / 2 + 0.25);
    xs.push(v.xOf(placeOf(note) + (lengthOf(note) * i) / steps));
    hs.push(Math.max(2, Math.sqrt(level / loudest) * v.row * 0.95 * edge));
  }
  g.beginPath();
  xs.forEach((x, i) => (i === 0 ? g.moveTo(x, y - (hs[i] as number)) : g.lineTo(x, y - (hs[i] as number))));
  for (let i = xs.length - 1; i >= 0; i--) g.lineTo(xs[i] as number, y + (hs[i] as number));
  g.closePath();
}

export function drawName(g: CanvasRenderingContext2D, v: SungView, note: StudioSungNote, extra: string) {
  const pitch = note.pitch + note.shift + v.semitones;
  const cents = Math.round((pitch - Math.round(pitch)) * 100);
  const text = extra || `${noteName(Math.round(pitch))}${cents ? ` ${cents > 0 ? "+" : ""}${cents}c` : ""}`;
  g.font = font;
  const w = g.measureText(text).width + 10;
  const x = Math.max(2, Math.min(v.width - w - 2, (v.xOf(placeOf(note)) + v.xOf(endOf(note))) / 2 - w / 2));
  const above = rowY(v, pitch) - v.row - 20;
  const y = above > topHeight + 2 ? above : rowY(v, pitch) + v.row + 4;
  g.fillStyle = "#f3efe6";
  g.beginPath();
  g.roundRect(x, y, w, 16, 4);
  g.fill();
  g.fillStyle = "#121114";
  g.textBaseline = "middle";
  g.fillText(text, x + 5, y + 8.5);
}

type Looks = { notes: StudioSungNote[]; picked: Set<string>; ink: string; loudest: number };

export function drawNotes(g: CanvasRenderingContext2D, v: SungView, reading: VoiceReading, { notes, picked, ink, loudest }: Looks) {
  for (const n of notes) {
    const [x0, x1] = [v.xOf(placeOf(n)), v.xOf(endOf(n))];
    if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > v.width) continue;
    const y = rowY(v, n.pitch + n.shift + v.semitones);
    if (!n.lane && (Math.abs(n.shift) > 0.3 || retimed(n))) {
      g.strokeStyle = "rgba(255,248,235,0.3)";
      g.lineWidth = 1;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(v.xOf(n.start), rowY(v, n.pitch + v.semitones));
      g.lineTo(v.xOf(n.end), rowY(v, n.pitch + v.semitones));
      g.stroke();
      g.setLineDash([]);
    }
    blob(g, v, reading, n, loudest, y);
    g.globalAlpha = n.muted ? 0.18 : 0.8;
    g.fillStyle = ink;
    g.fill();
    g.globalAlpha = 1;
    if (!picked.has(n.id) && !n.lane) continue;
    g.strokeStyle = picked.has(n.id) ? "#f3efe6" : "rgba(255,248,235,0.45)";
    g.lineWidth = picked.has(n.id) ? 1.5 : 1;
    g.stroke();
  }
  for (const lane of lanesOf(notes).values()) drawCurve(g, v, reading, lane);
}

function drawCurve(g: CanvasRenderingContext2D, v: SungView, reading: VoiceReading, lane: StudioSungNote[]) {
  const { by } = shapeCurve(reading, lane);
  g.strokeStyle = "#121114";
  g.lineWidth = 1.6;
  g.lineJoin = "round";
  g.beginPath();
  let open = false;
  let last = -9;
  lane.forEach((note, k) => {
    const before = lane[k - 1];
    if (!before || !follows(before, note)) open = false;
    for (let i = Math.round(note.start / reading.step); i < Math.min(reading.notes.length, Math.round(note.end / reading.step)); i++) {
      const p = reading.notes[i] as number;
      const x = p ? v.xOf(placeOf(note) + (i * reading.step - note.start) * note.stretch) : -99;
      if (!p || x < -20 || x > v.width + 20) {
        open = false;
        continue;
      }
      if (open && Math.abs(x - last) < 0.8) continue;
      const y = rowY(v, p + (by[i] as number) + v.semitones);
      if (open) g.lineTo(x, y);
      else g.moveTo(x, y);
      open = true;
      last = x;
    }
  });
  g.stroke();
  g.strokeStyle = "rgba(255,248,235,0.75)";
  g.lineWidth = 0.7;
  g.stroke();
}
