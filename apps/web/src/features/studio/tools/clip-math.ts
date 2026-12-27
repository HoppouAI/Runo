import type { StudioDoc, StudioPoint, StudioRegion, StudioTrack } from "@runo/shared";
import { trimStart } from "../edits";
import { cutOut,regionEnd, secondsPerBeat, sliceRegion, uid } from "../model";

const shortest = 0.0625;
export type Lengths = Map<string, number>;

export const soundSeconds = (region: StudioRegion, lengths: Lengths) => (region.assetId ? (lengths.get(region.assetId) ?? Infinity) : Infinity) / region.rate;

export function clipRoom(region: StudioRegion, spb: number, lengths: Lengths) {
  return region.kind === "audio" ? Math.max(shortest, (soundSeconds(region, lengths) - region.offset) / spb) : Infinity;
}

export function unrolled(region: StudioRegion): StudioRegion[] {
  if (!region.loop || region.loop >= region.length) return [{ ...region, loop: 0 }];
  const count = Math.ceil(region.length / region.loop - 1e-6);
  return Array.from({ length: count }, (_, i) => ({
    ...region,
    id: i === 0 ? region.id : uid(),
    loop: 0,
    start: region.start + i * region.loop,
    length: Math.min(region.loop, region.length - i * region.loop),
    fadeIn: i === 0 ? region.fadeIn : 0,
    fadeOut: i === count - 1 ? region.fadeOut : 0,
  }));
}

export function slicedAt(region: StudioRegion, beat: number, spb: number): StudioRegion[] {
  if (beat <= region.start + 0.01 || beat >= regionEnd(region) - 0.01) return [region];
  return sliceRegion(region, beat, spb) ?? unrolled(region).flatMap((r) => sliceRegion(r, beat, spb) ?? [r]);
}

export function without(region: StudioRegion, from: number, to: number, spb: number): StudioRegion[] {
  if (regionEnd(region) <= from || region.start >= to) return [region];
  return slicedAt(region, to, spb).flatMap((r) => cutOut(r, from, to, spb));
}

export const within = (region: StudioRegion, from: number, to: number, spb: number) => without(region, to, Infinity, spb).flatMap((r) => without(r, -Infinity, from, spb));

export function trimmed(region: StudioRegion, from: number | undefined, until: number | undefined, spb: number, lengths: Lengths): StudioRegion[] {
  if (region.loop && from !== undefined) return without(region, -Infinity, from, spb).flatMap((r) => (until === undefined ? r : without(r, until, Infinity, spb)));
  const next = from === undefined ? region : trimStart(region, from, spb);
  if (until === undefined) return [next];
  const wanted = Math.max(shortest, until - next.start);
  if (next.loop) return [{ ...next, length: wanted, loop: wanted <= next.loop ? 0 : next.loop }];
  const length = Math.min(wanted, clipRoom(next, spb, lengths));
  return [{ ...next, length, fadeOut: Math.min(next.fadeOut, length) }];
}

export function turned(region: StudioRegion, spb: number, lengths: Lengths): StudioRegion {
  const total = soundSeconds(region, lengths);
  if (!Number.isFinite(total)) return region;
  return { ...region, reversed: !region.reversed, offset: Math.max(0, total - region.offset - (region.loop || region.length) * spb) };
}

export function sourceSpan(region: StudioRegion, spb: number, lengths: Lengths): [number, number] {
  const total = region.assetId ? (lengths.get(region.assetId) ?? Infinity) : Infinity;
  const [a, b] = [region.offset * region.rate, (region.offset + (region.loop || region.length) * spb) * region.rate];
  return region.reversed && Number.isFinite(total) ? [Math.max(0, total - b), total - a] : [a, Math.min(b, total)];
}

const shifted = (points: StudioPoint[], at: number, by: number) => points.map((p) => (p.beat >= at - 1e-6 ? { ...p, beat: Math.max(0, p.beat + by) } : p));
const eachLane = (track: StudioTrack, change: (points: StudioPoint[]) => StudioPoint[]) => Object.fromEntries(Object.entries(track.automation).map(([key, points]) => [key, change(points)] as const).filter(([, points]) => points.length > 0));

export function insertTime(doc: StudioDoc, at: number, beats: number): StudioDoc {
  const spb = secondsPerBeat(doc.bpm);
  const move = (x: number) => (x >= at - 1e-6 ? x + beats : x);
  return {
    ...doc,
    cycle: { ...doc.cycle, start: move(doc.cycle.start), end: move(doc.cycle.end) },
    tracks: doc.tracks.map((t) => ({ ...t, automation: eachLane(t, (points) => shifted(points, at, beats)), regions: t.regions.flatMap((r) => slicedAt(r, at, spb)).map((r) => (r.start >= at - 0.01 ? { ...r, start: r.start + beats } : r)) })),
  };
}

export function deleteTime(doc: StudioDoc, from: number, to: number): StudioDoc {
  const spb = secondsPerBeat(doc.bpm);
  const by = to - from;
  const move = (x: number) => (x >= to ? x - by : Math.min(x, from));
  return {
    ...doc,
    cycle: { ...doc.cycle, start: move(doc.cycle.start), end: move(doc.cycle.end) },
    tracks: doc.tracks.map((t) => ({
      ...t,
      automation: eachLane(t, (points) => shifted(points.filter((p) => p.beat < from || p.beat >= to), to, -by)),
      regions: t.regions.flatMap((r) => without(r, from, to, spb)).map((r) => (r.start >= to - 0.01 ? { ...r, start: r.start - by } : r)),
    })),
  };
}

export function repeatTime(doc: StudioDoc, from: number, to: number, times: number): StudioDoc {
  const spb = secondsPerBeat(doc.bpm);
  const span = to - from;
  const wide = insertTime(doc, to, span * times);
  const turns = Array.from({ length: times }, (_, i) => span * (i + 1));
  return {
    ...wide,
    tracks: wide.tracks.map((t, i) => {
      const source = doc.tracks[i] as StudioTrack;
      const pieces = source.regions.flatMap((r) => within(r, from, to, spb));
      const automation = Object.fromEntries(
        Object.entries(t.automation).map(([key, points]) => {
          const inside = (source.automation[key] ?? []).filter((p) => p.beat >= from && p.beat < to);
          return [key, [...points, ...turns.flatMap((by) => inside.map((p) => ({ ...p, id: uid(), beat: p.beat + by })))].sort((a, b) => a.beat - b.beat)];
        }),
      );
      return { ...t, automation, regions: [...t.regions, ...turns.flatMap((by) => pieces.map((r) => ({ ...r, id: uid(), start: r.start + by })))] };
    }),
  };
}
