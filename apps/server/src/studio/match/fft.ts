export type Fft = { size: number; run: (re: Float64Array, im: Float64Array) => void };
const plans = new Map<number, Fft>();

function quarters(xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array, turns: Float64Array, stride: number) {
  const gap = xr.length >> 2;
  const count = gap / stride;
  for (let p = 0; p < count; p++) {
    const w = p * 6;
    const w1r = turns[w] as number;
    const w1i = turns[w + 1] as number;
    const w2r = turns[w + 2] as number;
    const w2i = turns[w + 3] as number;
    const w3r = turns[w + 4] as number;
    const w3i = turns[w + 5] as number;
    const from = p * stride;
    const until = from + stride;
    let to = from * 4;
    for (let a = from; a < until; a++, to++) {
      const b = a + gap;
      const c = b + gap;
      const d = c + gap;
      const ar = xr[a] as number;
      const ai = xi[a] as number;
      const br = xr[b] as number;
      const bi = xi[b] as number;
      const cr = xr[c] as number;
      const ci = xi[c] as number;
      const dr = xr[d] as number;
      const di = xi[d] as number;
      const sr = ar + cr;
      const si = ai + ci;
      const tr = ar - cr;
      const ti = ai - ci;
      const ur = br + dr;
      const ui = bi + di;
      const vr = br - dr;
      const vi = bi - di;
      const er = tr + vi;
      const ei = ti - vr;
      const fr = sr - ur;
      const fi = si - ui;
      const gr = tr - vi;
      const gi = ti + vr;
      const y1 = to + stride;
      const y2 = y1 + stride;
      const y3 = y2 + stride;
      yr[to] = sr + ur;
      yi[to] = si + ui;
      yr[y1] = er * w1r - ei * w1i;
      yi[y1] = er * w1i + ei * w1r;
      yr[y2] = fr * w2r - fi * w2i;
      yi[y2] = fr * w2i + fi * w2r;
      yr[y3] = gr * w3r - gi * w3i;
      yi[y3] = gr * w3i + gi * w3r;
    }
  }
}

function halves(xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array) {
  const gap = xr.length >> 1;
  for (let a = 0, b = gap; a < gap; a++, b++) {
    const ar = xr[a] as number;
    const ai = xi[a] as number;
    const br = xr[b] as number;
    const bi = xi[b] as number;
    yr[a] = ar + br;
    yi[a] = ai + bi;
    yr[b] = ar - br;
    yi[b] = ai - bi;
  }
}

export function fftOf(size: number): Fft {
  const known = plans.get(size);
  if (known) return known;
  const stages: { stride: number; turns: Float64Array }[] = [];
  let left = size;
  for (; left >= 4; left /= 4) {
    const length = left;
    const turns = new Float64Array((length / 4) * 6);
    for (let p = 0; p < length / 4; p++) {
      for (let k = 1; k < 4; k++) {
        turns[p * 6 + k * 2 - 2] = Math.cos((2 * Math.PI * p * k) / length);
        turns[p * 6 + k * 2 - 1] = -Math.sin((2 * Math.PI * p * k) / length);
      }
    }
    stages.push({ stride: size / length, turns });
  }
  const [spareR, spareI] = [new Float64Array(size), new Float64Array(size)];
  const run = (re: Float64Array, im: Float64Array) => {
    let [xr, xi, yr, yi]: Float64Array[] = [re, im, spareR, spareI] as [Float64Array, Float64Array, Float64Array, Float64Array];
    for (const { stride, turns } of stages) {
      quarters(xr, xi, yr, yi, turns, stride);
      [xr, xi, yr, yi] = [yr, yi, xr, xi];
    }
    if (left === 2) {
      halves(xr, xi, yr, yi);
      [xr, xi] = [yr, yi];
    }
    if (xr === re) return;
    re.set(xr);
    im.set(xi);
  };
  const plan = { size, run };
  plans.set(size, plan);
  return plan;
}

type Pair = { lr: Float32Array; li: Float32Array; rr: Float32Array; ri: Float32Array };
export type Room = { parts: Pair[]; length: number };
const block = 16384;
const n = block * 2;
const bins = block + 1;
const blank = (): Pair => ({ lr: new Float32Array(bins), li: new Float32Array(bins), rr: new Float32Array(bins), ri: new Float32Array(bins) });
const [workR, workI] = [new Float64Array(n), new Float64Array(n)];
const [tailL, tailR] = [new Float64Array(block), new Float64Array(block)];
const sum = { lr: new Float64Array(bins), li: new Float64Array(bins), rr: new Float64Array(bins), ri: new Float64Array(bins) };
const history: Pair[] = [];

function blockOf(left: Float32Array, right: Float32Array, from: number, { lr, li, rr, ri }: Pair) {
  const until = Math.min(left.length, from + block);
  workR.fill(0);
  workI.fill(0);
  workR.set(left.subarray(from, until));
  workI.set(right.subarray(from, until));
  fftOf(n).run(workR, workI);
  for (let k = 0; k < bins; k++) {
    const m = (n - k) & (n - 1);
    const kr = workR[k] as number;
    const ki = workI[k] as number;
    const mr = workR[m] as number;
    const mi = workI[m] as number;
    lr[k] = (kr + mr) / 2;
    li[k] = (ki - mi) / 2;
    rr[k] = (ki + mi) / 2;
    ri[k] = (mr - kr) / 2;
  }
}

export function roomOf(left: Float32Array, right: Float32Array): Room {
  const parts = Array.from({ length: Math.ceil(left.length / block) }, (_, p) => {
    const pair = blank();
    blockOf(left, right, p * block, pair);
    return pair;
  });
  return { parts, length: left.length };
}

function multiply(re: Float64Array, im: Float64Array, ar: Float32Array, ai: Float32Array, br: Float32Array, bi: Float32Array) {
  for (let k = 0; k < bins; k++) {
    const x = ar[k] as number;
    const y = ai[k] as number;
    const u = br[k] as number;
    const v = bi[k] as number;
    re[k] = (re[k] as number) + x * u - y * v;
    im[k] = (im[k] as number) + x * v + y * u;
  }
}

export function convolve([left, right]: [Float32Array, Float32Array], { parts }: Room, [outL, outR]: [Float32Array, Float32Array]) {
  const length = left.length;
  tailL.fill(0);
  tailR.fill(0);
  while (history.length < parts.length) history.push(blank());
  const { lr, li, rr, ri } = sum;
  for (let b = 0; b * block < length; b++) {
    blockOf(left, right, b * block, history[b % parts.length] as Pair);
    for (const data of [lr, li, rr, ri]) data.fill(0);
    for (let p = 0; p < parts.length && p <= b; p++) {
      const sound = history[(b - p) % parts.length] as Pair;
      const room = parts[p] as Pair;
      multiply(lr, li, sound.lr, sound.li, room.lr, room.li);
      multiply(rr, ri, sound.rr, sound.ri, room.rr, room.ri);
    }
    for (let k = 0; k < bins; k++) {
      const a = lr[k] as number;
      const c = li[k] as number;
      const d = rr[k] as number;
      const e = ri[k] as number;
      if (k > 0 && k < block) {
        workR[n - k] = a + e;
        workI[n - k] = c - d;
      }
      workR[k] = a - e;
      workI[k] = -(c + d);
    }
    fftOf(n).run(workR, workI);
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
