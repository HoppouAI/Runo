import { bandCount, frameSeconds, picture, rate, type Stereo } from "./measure";
import { levelsOf } from "./pieces";

export type Span = { from: number; to: number };
export type Part = Span & { group: number };

const stepFrames = 12;
const stepSeconds = stepFrames * frameSeconds;
const shortestPart = 3;
const shortestGroup = 2.5;
const sameSound = 3.2;
const mostGroups = 5;
const nudgeSeconds = 0.6;
const bandsPerRow = 4;
const wild = 14;

const at = (data: ArrayLike<number>, i: number) => data[i] as number;
const toDb = (power: number) => 10 * Math.log10(power);
const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

type Step = { sung: number; row: number[] };

function stepsOf(own: Stereo, ref: Stereo, lag: number, bands: number): Step[] {
  const [a, b] = [picture(own), picture(ref)];
  const shift = Math.round(lag / frameSeconds);
  const powerOf = ({ mid, side }: typeof a, f: number, from = 0, to = bands) => {
    let sum = 0;
    for (let k = f * bandCount + from; k < f * bandCount + to; k++) sum += at(mid, k) + at(side, k);
    return sum;
  };
  const topOf = (p: typeof a) => {
    const all = Array.from({ length: p.frames }, (_, f) => powerOf(p, f)).sort((x, y) => x - y);
    return at(all, Math.floor(all.length * 0.95)) + 1e-12;
  };
  const [topA, topB] = [topOf(a), topOf(b)];
  const rows = Math.ceil(bands / bandsPerRow);
  return Array.from({ length: Math.max(1, Math.floor(a.frames / stepFrames)) }, (_, s) => {
    const mine = new Float64Array(rows);
    const theirs = new Float64Array(rows);
    const sides = [0, 0, 0, 0];
    let sung = 0;
    for (let f = s * stepFrames; f < (s + 1) * stepFrames; f++) {
      const g = f + shift;
      if (g < 0 || g >= b.frames || powerOf(a, f) < topA * 10 ** -3 || powerOf(b, g) < topB * 10 ** -3) continue;
      sung++;
      for (let r = 0; r < rows; r++) {
        const [from, to] = [r * bandsPerRow, Math.min(bands, (r + 1) * bandsPerRow)];
        mine[r] = at(mine, r) + powerOf(a, f, from, to);
        theirs[r] = at(theirs, r) + powerOf(b, g, from, to);
      }
      for (let k = 0; k < bands; k++) {
        sides[0] = at(sides, 0) + at(a.mid, f * bandCount + k);
        sides[1] = at(sides, 1) + at(a.side, f * bandCount + k);
        sides[2] = at(sides, 2) + at(b.mid, g * bandCount + k);
        sides[3] = at(sides, 3) + at(b.side, g * bandCount + k);
      }
    }
    const wide = (mid: number, side: number) => Math.max(-24, toDb(side + 1e-12) - toDb(mid + 1e-12));
    const row = Array.from({ length: rows }, (_, r) => toDb(at(theirs, r) + topB * 1e-5) - toDb(at(mine, r) + topA * 1e-5));
    return { sung: sung / stepFrames, row: [...row, wide(at(sides, 2), at(sides, 3)) - wide(at(sides, 0), at(sides, 1))] };
  });
}

function cutsIn(steps: Step[]) {
  const sungSteps = steps.filter((s) => s.sung > 0.3);
  const size = steps[0]?.row.length ?? 0;
  if (sungSteps.length < 20) return [0, steps.length];
  const centers = Array.from({ length: size }, (_, k) => middleOf(sungSteps.map((s) => at(s.row, k))));
  const noise = centers.map((_, k) => Math.max(1, middleOf(sungSteps.slice(1).map((s, i) => Math.abs(at(s.row, k) - at((sungSteps[i] as Step).row, k)))) / 0.95));
  const n = steps.length;
  const weight = new Float64Array(n + 1);
  const sums = centers.map(() => new Float64Array(n + 1));
  const squares = new Float64Array(n + 1);
  steps.forEach(({ sung, row }, i) => {
    weight[i + 1] = at(weight, i) + sung;
    let total = 0;
    row.forEach((x, k) => {
      const v = Math.max(-wild, Math.min(wild, x - at(centers, k))) / at(noise, k);
      (sums[k] as Float64Array)[i + 1] = at(sums[k] as Float64Array, i) + v * sung;
      total += v * v * sung;
    });
    squares[i + 1] = at(squares, i) + total;
  });
  const cost = (from: number, to: number) => {
    const w = at(weight, to) - at(weight, from);
    if (w < 0.5) return 0;
    let fixed = 0;
    for (const s of sums) fixed += (at(s, to) - at(s, from)) ** 2;
    return at(squares, to) - at(squares, from) - fixed / w;
  };
  const shortest = Math.round(shortestPart / stepSeconds);
  const price = 1.4 * size * Math.log(n);
  const best = new Float64Array(n + 1).fill(Infinity);
  const back = new Int32Array(n + 1);
  best[0] = -price;
  for (let to = shortest; to <= n; to++) {
    for (let from = 0; from <= to - shortest; from++) {
      if (at(best, from) === Infinity) continue;
      const total = at(best, from) + price + cost(from, to);
      if (total < at(best, to)) {
        best[to] = total;
        back[to] = from;
      }
    }
  }
  const cuts = [n];
  while (at(cuts, 0) > 0) cuts.unshift(at(back, at(cuts, 0)));
  return cuts;
}

type Group = { sung: number; row: number[]; pieces: number[] };

function grouped(steps: Step[], cuts: number[]) {
  const pieces = cuts.slice(1).map((to, i): Group => {
    const mine = steps.slice(at(cuts, i), to);
    const sung = mine.reduce((sum, s) => sum + s.sung, 0);
    return { sung, row: (mine[0] as Step).row.map((_, k) => mine.reduce((sum, s) => sum + at(s.row, k) * s.sung, 0) / (sung || 1)), pieces: [i] };
  });
  let groups = pieces;
  const gap = (a: Group, b: Group) => Math.sqrt(a.row.reduce((sum, x, k) => sum + (x - at(b.row, k)) ** 2, 0) / a.row.length);
  const join = (a: Group, b: Group): Group => {
    const sung = a.sung + b.sung;
    return { sung, row: a.row.map((x, k) => (x * a.sung + at(b.row, k) * b.sung) / (sung || 1)), pieces: [...a.pieces, ...b.pieces] };
  };
  while (groups.length > 1) {
    const pairs = groups.flatMap((a, i) => groups.slice(i + 1).map((b) => ({ a, b, gap: gap(a, b) })));
    const near = pairs.reduce((x, y) => (y.gap < x.gap ? y : x));
    const small = pairs.filter(({ a, b }) => Math.min(a.sung, b.sung) * stepSeconds < shortestGroup).sort((x, y) => x.gap - y.gap)[0];
    const pair = near.gap < sameSound || groups.length > mostGroups ? near : small;
    if (!pair) break;
    groups = [...groups.filter((g) => g !== pair.a && g !== pair.b), join(pair.a, pair.b)];
  }
  return groups.sort((a, b) => b.sung - a.sung);
}

function calmest(levels: Float32Array, seconds: number) {
  const perSecond = rate / 480;
  const reach = Math.round(nudgeSeconds * perSecond);
  const middle = Math.round(seconds * perSecond);
  let best = { f: middle, score: Infinity };
  for (let f = Math.max(3, middle - reach); f <= Math.min(levels.length - 4, middle + reach); f++) {
    let sum = 0;
    for (let k = f - 3; k <= f + 3; k++) sum += at(levels, k) / 7;
    const score = sum + (12 * Math.abs(f - middle)) / reach;
    if (score < best.score) best = { f, score };
  }
  return best.f / perSecond;
}

export function partsOf(own: Stereo, ref: Stereo, lag: number, bands: number): Part[] {
  const seconds = own[0].length / rate;
  const steps = stepsOf(own, ref, lag, bands);
  const cuts = cutsIn(steps);
  const groups = grouped(steps, cuts);
  const groupOf = cuts.slice(1).map((_, i) => groups.findIndex((g) => g.pieces.includes(i)));
  const levels = levelsOf(own);
  const parts: Part[] = [];
  groupOf.forEach((group, i) => {
    const last = parts.at(-1);
    const to = i === groupOf.length - 1 ? seconds : at(cuts, i + 1) * stepSeconds;
    if (last?.group === group) last.to = to;
    else parts.push({ from: last?.to ?? 0, to, group });
  });
  parts.slice(1).forEach((part, i) => {
    part.from = calmest(levels, part.from);
    (parts[i] as Part).to = part.from;
  });
  return parts;
}
