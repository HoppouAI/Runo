import type { StudioSungNote } from "@runo/shared";

export const placeOf = (s: StudioSungNote) => s.start + s.move;
export const lengthOf = (s: StudioSungNote) => (s.end - s.start) * s.stretch;
export const endOf = (s: StudioSungNote) => placeOf(s) + lengthOf(s);
export const retimed = (s: StudioSungNote) => Math.abs(s.move) > 1e-4 || Math.abs(s.stretch - 1) > 1e-4;
export const follows = (a: StudioSungNote, b: StudioSungNote) => a.lane === b.lane && Math.abs(b.start - a.end) < 0.012;

export function lanesOf(sung: StudioSungNote[]) {
  const lanes = new Map<string, StudioSungNote[]>();
  for (const s of sung) {
    const lane = lanes.get(s.lane);
    if (lane) lane.push(s);
    else lanes.set(s.lane, [s]);
  }
  for (const lane of lanes.values()) lane.sort((a, b) => a.start - b.start);
  return lanes;
}

export type TimeMap = { to: (source: number) => number; from: (placed: number) => number };

function line(xs: number[], ys: number[], x: number) {
  let low = 0;
  let high = xs.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((xs[middle] as number) <= x) low = middle;
    else high = middle;
  }
  const [x0, x1, y0, y1] = [xs[low] as number, xs[high] as number, ys[low] as number, ys[high] as number];
  if (x <= x0 || x1 <= x0) return y0 + x - x0;
  return x >= x1 ? y1 + x - x1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

export function timeMap(lane: StudioSungNote[], from: [number, number] | null, to: [number, number] | null): TimeMap {
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => {
    const last = xs.length - 1;
    if (last >= 0 && (x <= (xs[last] as number) + 1e-6 || y <= (ys[last] as number) + 1e-6)) return;
    xs.push(x);
    ys.push(y);
  };
  if (from) add(...from);
  lane.forEach((s, i) => {
    const before = lane[i - 1];
    const after = lane[i + 1];
    const start = placeOf(s);
    const end = after && follows(s, after) ? placeOf(after) : endOf(s);
    const size = s.end - s.start;
    add(s.start, start);
    const attack = Math.min(0.045, size / 4, (end - start) / 4);
    if (!(before && follows(before, s)) && Math.abs((end - start) / size - 1) > 0.01) add(s.start + attack, start + attack);
    add(s.end, end);
  });
  if (to) add(...to);
  if (xs.length === 0) add(0, 0);
  return { to: (x) => line(xs, ys, x), from: (y) => line(ys, xs, y) };
}
