import { giveBack, mark, run, take, view } from "./simd";

type Fourier = { re: number; im: number; size: number; run: () => void };
const plans = new Map<number, Fourier>();

export function fourier(size: number): Fourier {
  const known = plans.get(size);
  if (known) return known;
  const [re, im, spareR, spareI] = [take(size), take(size), take(size), take(size)] as [number, number, number, number];
  const stages: { stride: number; turns: number }[] = [];
  let left = size;
  for (; left >= 4; left /= 4) {
    const count = left / 4;
    const turns = take(count * 6);
    const values = view(turns, count * 6);
    const firstOne = left === size;
    for (let p = 0; p < count; p++) {
      for (let k = 0; k < 3; k++) {
        const angle = (2 * Math.PI * p * (k + 1)) / left;
        values[firstOne ? k * 2 * count + p : p * 6 + k * 2] = Math.cos(angle);
        values[firstOne ? (k * 2 + 1) * count + p : p * 6 + k * 2 + 1] = -Math.sin(angle);
      }
    }
    stages.push({ stride: size / left, turns });
  }
  const go = () => {
    let [xr, xi, yr, yi] = [re, im, spareR, spareI];
    for (const { stride, turns } of stages) {
      if (stride === 1) run.first(xr, xi, yr, yi, turns, size);
      else run.quarters(xr, xi, yr, yi, turns, size, stride * 4);
      [xr, xi, yr, yi] = [yr, yi, xr, xi];
    }
    if (left === 2) {
      run.halves(xr, xi, yr, yi, size * 2);
      [xr, xi] = [yr, yi];
    }
    if (xr === re) return;
    view(re, size).set(view(xr, size));
    view(im, size).set(view(xi, size));
  };
  const plan = { re, im, size, run: go };
  plans.set(size, plan);
  return plan;
}

type Pair = { lr: number; li: number; rr: number; ri: number };
export type Room = { parts: Pair[]; length: number };
const block = 16384;
const n = block * 2;
const bins = block + 1;
const binBytes = (bins + 3) * 4;
const blank = (): Pair => ({ lr: take(bins + 4), li: take(bins + 4), rr: take(bins + 4), ri: take(bins + 4) });
const whole = fourier(n);
const sum = blank();
const sumParts = [sum.lr, sum.li, sum.rr, sum.ri];
const mostParts = 16;
const history = Array.from({ length: mostParts }, blank);
const [tailL, tailR] = [new Float32Array(block), new Float32Array(block)];
const roomsFrom = mark();

function blockOf(left: Float32Array, right: Float32Array, from: number, { lr, li, rr, ri }: Pair) {
  const until = Math.min(left.length, from + block);
  for (const [spot, data] of [[whole.re, left], [whole.im, right]] as const) {
    const work = view(spot, n);
    work.set(data.subarray(from, until));
    work.fill(0, until - from);
  }
  whole.run();
  run.split(whole.re, whole.im, lr, li, rr, ri, n * 4);
  const [re, im] = [view(whole.re, 1)[0] as number, view(whole.im, 1)[0] as number];
  view(lr, 1)[0] = re;
  view(li, 1)[0] = 0;
  view(rr, 1)[0] = im;
  view(ri, 1)[0] = 0;
}

export const forgetRooms = () => giveBack(roomsFrom);

export function roomOf(left: Float32Array, right: Float32Array): Room {
  const parts = Array.from({ length: Math.ceil(left.length / block) }, (_, p) => {
    const pair = blank();
    blockOf(left, right, p * block, pair);
    return pair;
  });
  if (parts.length > mostParts) throw new Error("That reverb is too long to try");
  return { parts, length: left.length };
}

export function convolve([left, right]: [Float32Array, Float32Array], { parts }: Room, [outL, outR]: [Float32Array, Float32Array]) {
  const length = left.length;
  tailL.fill(0);
  tailR.fill(0);
  for (let b = 0; b * block < length; b++) {
    blockOf(left, right, b * block, history[b % parts.length] as Pair);
    for (const spot of sumParts) view(spot, bins + 3).fill(0);
    for (let p = 0; p < parts.length && p <= b; p++) {
      const sound = history[(b - p) % parts.length] as Pair;
      const room = parts[p] as Pair;
      run.multiply(sum.lr, sum.li, sound.lr, sound.li, room.lr, room.li, binBytes);
      run.multiply(sum.rr, sum.ri, sound.rr, sound.ri, room.rr, room.ri, binBytes);
    }
    run.join(whole.re, whole.im, sum.lr, sum.li, sum.rr, sum.ri, n * 4);
    const [workR, workI] = [view(whole.re, n), view(whole.im, n)];
    workR[0] = view(sum.lr, 1)[0] as number;
    workI[0] = -(view(sum.rr, 1)[0] as number);
    whole.run();
    const start = b * block;
    const until = Math.min(block, length - start);
    for (let i = 0; i < until; i++) {
      outL[start + i] = ((workR[i] as number) + (tailL[i] as number)) / n;
      outR[start + i] = -((workI[i] as number) + (tailR[i] as number)) / n;
    }
    tailL.set(workR.subarray(block));
    tailR.set(workI.subarray(block));
  }
}
