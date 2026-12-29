import { memo, useEffect, useRef } from "react";
import type { StudioRegion, StudioTrack } from "@runo/shared";
import { regionWave, useAssets } from "../engine/assets";
import { drumRows } from "../engine/drums";
import { useLive } from "../engine/live-stems";
import { peakStep, type Peaks } from "../engine/peaks";
import { patternBeats, regionEvents, stepsPerBeat } from "../engine/schedule";
import { dbToGain, regionEnd, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { fitCanvas, useView } from "./view";

export function drawWave(g: CanvasRenderingContext2D, peaks: Peaks, sampleRate: number, width: number, height: number, color: string, gain: number, timeAt: (x: number) => number, at = (time: number) => time) {
  g.fillStyle = color;
  const middle = height / 2;
  const scale = middle * 0.94 * gain;
  for (let x = 0; x < width; x++) {
    const from = timeAt(x);
    const to = timeAt(x + 1);
    if (from < 0) continue;
    const one = at(from);
    const two = at(to > from ? to : from);
    const a = Math.floor((Math.min(one, two) * sampleRate) / peakStep);
    const b = Math.max(a + 1, Math.ceil((Math.max(one, two) * sampleRate) / peakStep));
    let low = 0;
    let high = 0;
    for (let i = Math.max(0, a); i < b && i < peaks.max.length; i++) {
      const mn = peaks.min[i] as number;
      const mx = peaks.max[i] as number;
      if (mn < low) low = mn;
      if (mx > high) high = mx;
    }
    const top = Math.max(0, middle - high * scale);
    const bottom = Math.min(height, middle - low * scale);
    g.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}

type Props = { track: StudioTrack; region: StudioRegion; height: number; pxPerBeat: number; ink: string };

export const RegionCanvas = memo(function RegionCanvas({ track, region, height, pxPerBeat, ink }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const viewLeft = useView((s) => s.left);
  const viewWidth = useView((s) => s.width);
  const version = useAssets((s) => (region.kind === "audio" ? s.version : 0));
  const filled = useLive((s) => (region.assetId ? s.filled[region.assetId] : undefined));
  const bpm = useStudio((s) => s.doc.bpm);
  const beatsPerBar = useStudio((s) => s.doc.beatsPerBar);
  const x0 = region.start * pxPerBeat;
  const full = region.length * pxPerBeat;
  const left = Math.max(0, viewLeft - x0);
  const width = Math.min(full, viewLeft + viewWidth - x0) - left;

  useEffect(() => {
    if (!ref.current || width <= 0) return;
    const g = fitCanvas(ref.current, width, height);
    if (!g) return;
    const span = region.loop || region.length;
    if (region.kind === "audio") {
      const wave = regionWave(region);
      const spb = secondsPerBeat(bpm);
      if (wave) {
        const timeAt = (x: number) => {
          const beat = (left + x) / pxPerBeat;
          const time = region.offset + (region.loop ? beat % region.loop : beat) * spb;
          return filled !== undefined && time >= filled ? -1 : time;
        };
        drawWave(g, wave.peaks, wave.sampleRate, width, height, ink, dbToGain(region.gain), timeAt, wave.at);
      }
      g.fillStyle = "rgba(11,10,12,0.5)";
      if (region.fadeIn > 0) {
        g.beginPath();
        g.moveTo(-left, 0);
        g.lineTo(region.fadeIn * pxPerBeat - left, 0);
        g.lineTo(-left, height);
        g.fill();
      }
      if (region.fadeOut > 0) {
        g.beginPath();
        g.moveTo(full - left, 0);
        g.lineTo(full - region.fadeOut * pxPerBeat - left, 0);
        g.lineTo(full - left, height);
        g.fill();
      }
    } else if (region.kind === "pattern") {
      g.fillStyle = ink;
      const rowHeight = height / drumRows.length;
      const size = Math.max(1.5, Math.min(rowHeight - 1.5, pxPerBeat / stepsPerBeat - 1));
      for (const e of regionEvents({ ...track, swing: 0 }, region, beatsPerBar, region.start + left / pxPerBeat - 0.3, region.start + (left + width) / pxPerBeat)) {
        const row = drumRows.findIndex((r) => r.key === e.drum);
        g.globalAlpha = 0.35 + e.velocity * 0.65;
        g.fillRect((e.beat - region.start) * pxPerBeat - left, row * rowHeight + (rowHeight - Math.min(size, rowHeight - 1)) / 2, size, Math.min(size, rowHeight - 1));
      }
      g.globalAlpha = 1;
    } else {
      const pitches = region.notes.map((n) => n.pitch);
      const low = Math.min(...pitches, 127);
      const high = Math.max(...pitches, 0);
      const middle = (low + high) / 2;
      const range = Math.max(12, high - low + 2);
      const h = Math.max(1.5, Math.min(6, height / range));
      g.fillStyle = ink;
      for (const e of regionEvents(track, region, beatsPerBar, Math.max(region.start, region.start + left / pxPerBeat - 16), regionEnd(region))) {
        const x = (e.beat - region.start) * pxPerBeat - left;
        if (x > width) continue;
        g.fillRect(x, height / 2 - ((e.pitch - middle) / range) * (height - h) - h / 2, Math.max(1.5, e.length * pxPerBeat - 1), h);
      }
    }
    const repeat = region.kind === "pattern" ? patternBeats(track, region, beatsPerBar) : span;
    if (region.loop || region.kind === "pattern") {
      for (let at = repeat - (region.kind === "pattern" ? region.offset % repeat : 0); at < region.length - 0.001; at += repeat) {
        const x = at * pxPerBeat - left;
        if (x < 0 || x > width) continue;
        g.fillStyle = region.kind === "pattern" ? "rgba(11,10,12,0.45)" : "rgba(255,248,235,0.75)";
        g.fillRect(x, 0, 1, height);
      }
      if (region.loop) {
        const start = Math.max(0, region.loop * pxPerBeat - left);
        g.fillStyle = "rgba(11,10,12,0.28)";
        g.fillRect(start, 0, width - start, height);
      }
    }
  }, [track, region, height, pxPerBeat, ink, left, width, full, version, filled, bpm, beatsPerBar]);

  if (width <= 0) return null;
  return <canvas ref={ref} className="pointer-events-none absolute bottom-0" style={{ left }} />;
});
