import type { StudioDoc, StudioNote, StudioRegion, StudioSungNote } from "@runo/shared";
import { middleOf, type VoiceReading } from "./engine/voice-read";
import { endOf, follows, lanesOf, placeOf, timeMap } from "./engine/voice-time";
import { clamp, gridBeats, scaleNotes, snapTo, uid, type GridSize } from "./model";

export const exact = (x: number) => Math.round(x * 1e4) / 1e4;
export const highest = 109;
export const lowest = 12;

export type SungTime = { beatOf: (seconds: number) => number; secondsOf: (beat: number) => number };

export function sungTimeOf(region: StudioRegion, spb: number, total: number): SungTime {
  const flip = (seconds: number) => (region.reversed ? total - seconds : seconds);
  return { beatOf: (seconds) => (flip(seconds) / region.rate - region.offset) / spb, secondsOf: (beat) => flip((beat * spb + region.offset) * region.rate) };
}

export function inRegion(region: StudioRegion, note: StudioSungNote, time: SungTime) {
  const [a, b] = [time.beatOf(placeOf(note)), time.beatOf(endOf(note))];
  return Math.max(a, b) > 0.001 && Math.min(a, b) < (region.loop || region.length) - 0.001;
}

export const moved = (n: StudioSungNote, by: number): StudioSungNote => ({ ...n, shift: exact(clamp(n.shift + by, -24, 24)) });
export const moveAll = (notes: StudioSungNote[], group: Set<string>, by: number) => notes.map((n) => (group.has(n.id) ? moved(n, by) : n));

export function moveRoom(notes: StudioSungNote[], semitones: number): [number, number] {
  let down = -48;
  let up = 48;
  for (const n of notes) {
    const now = n.pitch + n.shift + semitones;
    down = Math.max(down, -24 - n.shift, lowest - now);
    up = Math.min(up, 24 - n.shift, highest - now);
  }
  return [Math.min(0, down), Math.max(0, up)];
}

function nearestNote(pitch: number, doc: Pick<StudioDoc, "key" | "scale">, from = -Infinity, to = Infinity) {
  const allowed = doc.key === null ? null : scaleNotes(doc.key, doc.scale);
  let best = Math.round(pitch);
  let far = Infinity;
  for (let p = Math.floor(pitch) - 6; p <= Math.ceil(pitch) + 6; p++) {
    if (p < from || p > to || (allowed && !allowed.has(((p % 12) + 12) % 12)) || Math.abs(p - pitch) >= far) continue;
    best = p;
    far = Math.abs(p - pitch);
  }
  return best;
}

export function snappedMove(from: number, wanted: number, [down, up]: [number, number], doc: Pick<StudioDoc, "key" | "scale">) {
  return clamp(nearestNote(clamp(wanted, from + down, from + up), doc, from + down - 0.001, from + up + 0.001) - from, down, up);
}

export function corrected(n: StudioSungNote, doc: Pick<StudioDoc, "key" | "scale">, semitones: number, center: number, steady: number): StudioSungNote {
  const now = n.pitch + n.shift + semitones;
  return { ...moved(n, (nearestNote(now, doc) - now) * center), drift: exact(Math.min(n.drift, 1 - steady)) };
}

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

export function boundsOf(region: StudioRegion, time: SungTime, total: number): [number, number] {
  const [a, b] = [time.secondsOf(0), time.secondsOf(region.loop || region.length)];
  return [Math.max(0, Math.min(a, b)), Math.min(total, Math.max(a, b))];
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

export function snapSeconds(region: StudioRegion, time: SungTime, grid: GridSize) {
  const step = gridBeats(grid, 4, 40);
  return (seconds: number) => time.secondsOf(snapTo(region.start + time.beatOf(seconds), step) - region.start);
}

export function timed(region: StudioRegion, notes: StudioSungNote[], chosen: Set<string>, time: SungTime, [low, high]: [number, number], grid: GridSize, strength: number) {
  const snap = snapSeconds(region, time, grid);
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
  return written(notes, lanes);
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

export const asSung = (notes: StudioSungNote[], group: Set<string>) =>
  resetTiming(notes, group).map((n) => (group.has(n.id) ? { ...n, shift: 0, drift: 1, vibrato: 1, formant: 0, gain: 0, muted: false } : n));

export type Center = (note: StudioSungNote) => StudioSungNote;

export const centerOf = ({ step, notes }: Pick<VoiceReading, "step" | "notes">): Center => (note) => {
  const pitch = middleOf(notes, Math.round(note.start / step), Math.round(note.end / step));
  return pitch > 0 ? { ...note, pitch: exact(pitch) } : note;
};

export function splitSung(notes: StudioSungNote[], id: string, seconds: number, right: string, center: Center) {
  const note = notes.find((n) => n.id === id);
  if (!note) return null;
  const at = exact(timeMap(lanesOf(notes).get(note.lane) ?? [], null, null).from(seconds));
  if (at - note.start < 0.03 || note.end - at < 0.03) return null;
  const [first, last] = [placeOf(note), endOf(note)];
  const halves = [
    center({ ...note, end: at, stretch: (seconds - first) / (at - note.start) }),
    center({ ...note, id: right, start: at, move: exact(seconds - at), stretch: (last - seconds) / (note.end - at) }),
  ];
  return notes.flatMap((n) => (n === note ? halves : [n]));
}

export function joinSung(notes: StudioSungNote[], picked: Set<string>, center: Center) {
  const out: StudioSungNote[] = [];
  for (const lane of lanesOf(notes).values()) {
    let open = false;
    for (const n of lane) {
      const last = out[out.length - 1];
      if (open && last && picked.has(n.id)) {
        const longer = n.end - n.start > last.end - last.start ? n : last;
        out[out.length - 1] = center({ ...longer, id: last.id, start: last.start, end: n.end, move: last.move, stretch: (endOf(n) - placeOf(last)) / (n.end - last.start) });
      } else out.push(n);
      open = picked.has(n.id);
    }
  }
  return out;
}

type Heard = { start: number; end: number; pitch: number; loud: number; tied: boolean };

function heard(notes: StudioSungNote[], semitones: number, loudOf: (note: StudioSungNote) => number) {
  const out: Heard[] = [];
  const sorted = [...notes].sort((a, b) => placeOf(a) - placeOf(b));
  sorted.forEach((n, i) => {
    const before = sorted[i - 1];
    out.push({ start: placeOf(n), end: endOf(n), pitch: Math.round(n.pitch + n.shift + semitones), loud: loudOf(n) * Math.pow(10, n.gain / 20), tied: !!before && follows(before, n) });
  });
  for (let i = 0; i < out.length; ) {
    const [n, before, after] = [out[i] as Heard, out[i - 1], out[i + 1]];
    if (n.end - n.start >= 0.075 || out.length === 1) i++;
    else if (after?.tied) {
      after.start = n.start;
      after.tied = n.tied;
      out.splice(i, 1);
    } else if (n.tied && before) {
      before.end = n.end;
      out.splice(i, 1);
    } else i++;
  }
  return out;
}

export function midiNotes(region: StudioRegion, sung: StudioSungNote[], time: SungTime, loudOf: (note: StudioSungNote) => number): StudioNote[] {
  const chosen = sung.filter((n) => !n.muted);
  const copies = chosen.filter((n) => n.lane);
  const shown = chosen.filter((n) => n.lane || !copies.some((c) => Math.min(endOf(c), endOf(n)) - Math.max(placeOf(c), placeOf(n)) > (endOf(n) - placeOf(n)) / 2));
  const list = heard(shown, region.semitones, loudOf);
  const loudest = Math.max(1e-6, ...list.map((n) => n.loud));
  const span = region.loop || region.length;
  return list.flatMap((n): StudioNote[] => {
    const [a, b] = [time.beatOf(n.start), time.beatOf(n.end)].sort((x, y) => x - y) as [number, number];
    const start = Math.max(0, a);
    const length = Math.min(span, b) - start;
    return length > 0.02 ? [{ id: uid(), pitch: clamp(n.pitch, 0, 127), start, length, velocity: clamp(0.3 + 0.65 * Math.sqrt(n.loud / loudest), 0.05, 1) }] : [];
  });
}
