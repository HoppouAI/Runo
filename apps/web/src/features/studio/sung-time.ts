import type { StudioRegion, StudioSungNote } from "@runo/shared";
import { assetBuffer } from "./engine/assets";
import { endOf, follows, lanesOf, placeOf } from "./engine/voice-time";
import { clamp, gridBeats, secondsPerBeat, snapTo, type GridSize } from "./model";
import { useStudio } from "./studio-store";
import { chosenNotes, sungNotes, sungTime, type SungTime } from "./sung-edits";

type Spot = { note: StudioSungNote; start: number; end: number };
const space = 0.015;
const least = ({ note, start, end }: Spot) => Math.min(end - start, Math.max(0.03, (note.end - note.start) * 0.3));
const most = ({ note, start, end }: Spot) => Math.max(end - start, (note.end - note.start) * 4);
const joined = (a: Spot | undefined, b: Spot | undefined) => !!a && !!b && follows(a.note, b.note);

function spotsOf(notes: StudioSungNote[]) {
  return [...lanesOf(notes).values()].map((lane) => lane.map((note): Spot => ({ note, start: placeOf(note), end: endOf(note) })));
}

function written(notes: StudioSungNote[], lanes: Spot[][]) {
  const next = new Map<string, StudioSungNote>();
  for (const { note, start, end } of lanes.flat()) {
    if (start === placeOf(note) && end === endOf(note)) continue;
    next.set(note.id, { ...note, move: Math.round((start - note.start) * 1e4) / 1e4, stretch: clamp(Math.round(((end - start) / (note.end - note.start)) * 1e6) / 1e6, 0.05, 20) });
  }
  return notes.map((n) => next.get(n.id) ?? n);
}

export function regionBounds(region: StudioRegion, time: SungTime): [number, number] {
  const [a, b] = [time.secondsOf(0), time.secondsOf(region.loop || region.length)];
  return [Math.max(0, Math.min(a, b)), Math.min(assetBuffer(region.assetId)?.duration ?? Infinity, Math.max(a, b))];
}

export function timeRoom(notes: StudioSungNote[], group: Set<string>, [low, high]: [number, number]): [number, number] {
  let [down, up] = [-Infinity, Infinity];
  for (const lane of spotsOf(notes)) {
    lane.forEach((s, i) => {
      if (!group.has(s.note.id)) return;
      const [before, after] = [lane[i - 1], lane[i + 1]];
      if (!before) down = Math.max(down, low - s.start);
      else if (!group.has(before.note.id)) {
        const gap = s.start - before.end;
        down = Math.max(down, joined(before, s) ? least(before) - (before.end - before.start) : Math.min(gap, space) - gap, low - s.start);
        if (joined(before, s)) up = Math.min(up, most(before) - (before.end - before.start));
      }
      if (!after) up = Math.min(up, high - s.end);
      else if (!group.has(after.note.id)) {
        const gap = after.start - s.end;
        up = Math.min(up, joined(s, after) ? after.end - after.start - least(after) : gap - Math.min(gap, space), high - s.end);
        if (joined(s, after)) down = Math.max(down, after.end - after.start - most(after));
      }
    });
  }
  return [Math.min(0, down), Math.max(0, up)];
}

export function shiftNotes(notes: StudioSungNote[], group: Set<string>, by: number) {
  const lanes = spotsOf(notes);
  for (const lane of lanes) {
    lane.forEach((s, i) => {
      if (!group.has(s.note.id)) return;
      s.start += by;
      s.end += by;
      const [before, after] = [lane[i - 1], lane[i + 1]];
      if (before && joined(before, s)) before.end = s.start;
      if (after && joined(s, after) && !group.has(after.note.id)) after.start = s.end;
    });
  }
  return written(notes, lanes);
}

export type Side = "start" | "end";

export function sizeRoom(notes: StudioSungNote[], id: string, side: Side, [low, high]: [number, number]): [number, number] {
  for (const lane of spotsOf(notes)) {
    const i = lane.findIndex((s) => s.note.id === id);
    const s = lane[i];
    if (!s) continue;
    const size = s.end - s.start;
    const other = side === "end" ? lane[i + 1] : lane[i - 1];
    const shorter = size - least(s);
    let longer = most(s) - size;
    let limit = shorter;
    if (!other) longer = Math.min(longer, side === "end" ? high - s.end : s.start - low);
    else if (side === "end" ? joined(s, other) : joined(other, s)) {
      longer = Math.min(longer, other.end - other.start - least(other));
      limit = Math.min(limit, most(other) - (other.end - other.start));
    } else {
      const gap = side === "end" ? other.start - s.end : s.start - other.end;
      longer = Math.min(longer, gap - Math.min(gap, space));
    }
    return side === "end" ? [Math.min(0, -limit), Math.max(0, longer)] : [Math.min(0, -longer), Math.max(0, limit)];
  }
  return [0, 0];
}

export function sizeNote(notes: StudioSungNote[], id: string, side: Side, by: number) {
  const lanes = spotsOf(notes);
  for (const lane of lanes) {
    const i = lane.findIndex((s) => s.note.id === id);
    const s = lane[i];
    if (!s) continue;
    const [before, after] = [lane[i - 1], lane[i + 1]];
    if (side === "end") {
      s.end += by;
      if (after && joined(s, after)) after.start = s.end;
    } else {
      s.start += by;
      if (before && joined(before, s)) before.end = s.start;
    }
  }
  return written(notes, lanes);
}

function settle(lane: Spot[], wanted: (number | null)[], high: number) {
  const shifts: (number | null)[] = [];
  let last = -1;
  lane.forEach((s, i) => {
    const want = wanted[i];
    const before = lane[last];
    shifts.push(null);
    if (want === null || want === undefined) return;
    if (before) {
      const was = s.start - before.start;
      const is = want - before.start - (shifts[last] as number);
      if (is < Math.min(was, Math.max(was * 0.5, 0.03)) || (is > was * 2.5 && joined(lane[i - 1], s))) return;
    }
    shifts[i] = want - s.start;
    last = i;
  });
  const full = shifts.map((shift, i) => {
    if (shift !== null) return shift;
    let a = i;
    let b = i;
    while (a >= 0 && shifts[a] === null) a--;
    while (b < lane.length && shifts[b] === null) b++;
    const [left, right] = [shifts[a] ?? null, shifts[b] ?? null];
    if (left === null || right === null) return left ?? right ?? 0;
    const [from, to] = [(lane[a] as Spot).start, (lane[b] as Spot).start];
    return left + ((right - left) * ((lane[i] as Spot).start - from)) / Math.max(1e-6, to - from);
  });
  const starts = lane.map((s, i) => s.start + (full[i] as number));
  return lane.map((s, i): Spot => {
    const start = starts[i] as number;
    const after = lane[i + 1];
    const next = starts[i + 1];
    if (after && next !== undefined && joined(s, after)) return { ...s, start, end: next };
    const gap = after ? Math.min(space, Math.max(0, after.start - s.end)) : 0;
    return { ...s, start, end: Math.max(start + 0.02, Math.min(s.end + (full[i] as number), next === undefined ? Math.max(high, s.end) : next - gap)) };
  });
}

export const timingGrids: GridSize[] = ["1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32"];

export function snapSeconds(region: StudioRegion, time: SungTime, grid: GridSize) {
  const step = gridBeats(grid, 4, 40);
  return (seconds: number) => time.secondsOf(snapTo(region.start + time.beatOf(seconds), step) - region.start);
}

export function correctTiming(region: StudioRegion, ids: string[], grid: GridSize, strength: number) {
  const { doc, editRegion } = useStudio.getState();
  const spb = secondsPerBeat(doc.bpm);
  const time = sungTime(region, spb);
  const notes = sungNotes(region) ?? [];
  const chosen = new Set(chosenNotes(region, ids, spb).map((n) => n.id));
  const snap = snapSeconds(region, time, grid);
  const [low, high] = regionBounds(region, time);
  const lanes = spotsOf(notes).map((lane) =>
    settle(
      lane,
      lane.map((s, i) => {
        if (!chosen.has(s.note.id)) return s.start;
        if (joined(lane[i - 1], s) && s.end - s.start < 0.09) return null;
        const at = snap(s.start);
        return at < low || at > high ? s.start : s.start + (at - s.start) * strength;
      }),
      high,
    ),
  );
  editRegion(region.id, { sung: written(notes, lanes) });
}

export function nudgeTime(region: StudioRegion, ids: string[], beats: number) {
  const { doc, editRegion } = useStudio.getState();
  const spb = secondsPerBeat(doc.bpm);
  const time = sungTime(region, spb);
  const notes = sungNotes(region) ?? [];
  const group = new Set(chosenNotes(region, ids, spb).map((n) => n.id));
  const by = clamp(time.secondsOf(beats) - time.secondsOf(0), ...timeRoom(notes, group, regionBounds(region, time)));
  if (Math.abs(by) > 1e-4) editRegion(region.id, { sung: shiftNotes(notes, group, by) }, "nudge");
}

export function resetNotes(region: StudioRegion, ids: string[]) {
  const group = new Set(ids);
  useStudio.getState().editRegion(region.id, (r) => ({
    ...r,
    sung: resetTiming(sungNotes(r) ?? [], group).map((n) => (group.has(n.id) ? { ...n, shift: 0, drift: 1, vibrato: 1, formant: 0, gain: 0, muted: false } : n)),
  }));
}

function resetTiming(notes: StudioSungNote[], group: Set<string>) {
  const lanes = spotsOf(notes).map((lane) => {
    if (lane[0]?.note.lane) return lane;
    const next = lane.map((s) => ({ ...s }));
    next.forEach((s, i) => {
      if (!group.has(s.note.id)) return;
      const [before, after] = [next[i - 1], next[i + 1]];
      const [left, right] = [joined(before, s), joined(s, after)];
      s.start = before && !group.has(before.note.id) ? Math.max(s.note.start, left ? before.start + 0.03 : before.end) : s.note.start;
      s.end = Math.max(s.start + 0.03, after && !group.has(after.note.id) ? Math.min(s.note.end, right ? after.end - 0.03 : after.start) : s.note.end);
      if (before && left) before.end = s.start;
      if (after && right) after.start = s.end;
    });
    return next;
  });
  return written(notes, lanes);
}
