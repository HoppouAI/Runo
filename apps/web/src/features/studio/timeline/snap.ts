import type { StudioDoc, StudioRegion } from "@runo/shared";
import { create } from "zustand";
import { currentGrid } from "../actions";
import { player } from "../engine/player";
import { findRegion, regionEnd, snapTo } from "../model";
import { useStudio } from "../studio-store";

const reach = 8;
const homeReach = 12;
const same = 1e-3;

export const useSnapLines = create<{ lines: number[] }>(() => ({ lines: [] }));

export function showLines(lines: number[]) {
  const old = useSnapLines.getState().lines;
  if (old.length !== lines.length || old.some((l, i) => l !== lines[i])) useSnapLines.setState({ lines });
}

function targets(doc: StudioDoc, moving: Set<string>) {
  const found = new Set<number>();
  for (const track of doc.tracks) {
    for (const r of track.regions) {
      if (!moving.has(r.id)) found.add(r.start).add(regionEnd(r));
    }
  }
  if (doc.cycle.on) found.add(doc.cycle.start).add(doc.cycle.end);
  if (!useStudio.getState().playing) found.add(player.position());
  return [...found];
}

const touching = (edges: number[], marks: number[]) => [...new Set(edges.filter((e) => marks.some((m) => Math.abs(m - e) < same)))];

export function edgeSnapper(doc: StudioDoc, region: StudioRegion) {
  const marks = targets(doc, new Set([region.id]));
  return (beat: number, free: boolean) => {
    const { snap, pxPerBeat } = useStudio.getState();
    if (!snap || free) return { beat, marks: [] };
    let best = snapTo(beat, currentGrid());
    for (const mark of marks) {
      const off = Math.abs(mark - beat);
      if (off * pxPerBeat <= reach && off <= Math.abs(best - beat)) best = mark;
    }
    return { beat: best, marks };
  };
}

export const showEdges = (region: StudioRegion, marks: number[]) => showLines(touching([region.start, regionEnd(region)], marks));

export function moveSnapper(doc: StudioDoc, ids: string[], region: StudioRegion) {
  const marks = targets(doc, new Set(ids));
  const picked = ids.flatMap((id) => findRegion(doc, id)?.region ?? []);
  const edges = [...new Set([region.start, regionEnd(region), Math.min(...picked.map((r) => r.start)), Math.max(...picked.map(regionEnd))])];
  return (by: number, rows: number, free: boolean) => {
    const { snap, pxPerBeat } = useStudio.getState();
    if (free) return { by, lines: [] };
    if (rows !== 0 && Math.abs(by) * pxPerBeat <= (snap ? homeReach : reach)) return { by: 0, lines: [...new Set([region.start, ...touching(edges, marks)])] };
    if (!snap) return { by, lines: [] };
    let best = snapTo(region.start + by, currentGrid()) - region.start;
    const offer = (shift: number) => {
      const off = Math.abs(shift - by);
      if (off * pxPerBeat <= reach && off <= Math.abs(best - by)) best = shift;
    };
    for (const mark of marks) for (const edge of edges) offer(mark - edge);
    offer(0);
    return { by: best, lines: touching(edges.map((e) => e + best), marks) };
  };
}
