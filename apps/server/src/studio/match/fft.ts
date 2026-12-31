export type Fft = { size: number; run: (re: Float64Array, im: Float64Array) => void };
const plans = new Map<number, Fft>();

export function fftOf(size: number): Fft {
  const known = plans.get(size);
  if (known) return known;
  const bits = Math.log2(size);
  const swaps = Uint32Array.from({ length: size }, (_, i) => {
    let out = 0;
    for (let b = 0; b < bits; b++) out = (out << 1) | ((i >> b) & 1);
    return out >>> 0;
  });
  const turns: { cos: Float64Array; sin: Float64Array }[] = [];
  for (let half = 1; half < size; half <<= 1) {
    turns.push({
      cos: Float64Array.from({ length: half }, (_, i) => Math.cos((Math.PI * i) / half)),
      sin: Float64Array.from({ length: half }, (_, i) => -Math.sin((Math.PI * i) / half)),
    });
  }
  const run = (re: Float64Array, im: Float64Array) => {
    for (let i = 0; i < size; i++) {
      const j = swaps[i] as number;
      if (j <= i) continue;
      const x = re[i] as number;
      const y = im[i] as number;
      re[i] = re[j] as number;
      im[i] = im[j] as number;
      re[j] = x;
      im[j] = y;
    }
    let half = 1;
    for (const { cos, sin } of turns) {
      for (let start = 0; start < size; start += half * 2) {
        for (let i = 0; i < half; i++) {
          const a = start + i;
          const b = a + half;
          const c = cos[i] as number;
          const s = sin[i] as number;
          const br = re[b] as number;
          const bi = im[b] as number;
          const ar = re[a] as number;
          const ai = im[a] as number;
          const x = br * c - bi * s;
          const y = br * s + bi * c;
          re[b] = ar - x;
          im[b] = ai - y;
          re[a] = ar + x;
          im[a] = ai + y;
        }
      }
      half *= 2;
    }
  };
  const plan = { size, run };
  plans.set(size, plan);
  return plan;
}

type Spectrum = { re: Float64Array; im: Float64Array };
type Pair = { left: Spectrum; right: Spectrum };
export type Room = { parts: Pair[]; length: number };
const block = 32768;
const n = block * 2;
const bins = block + 1;
const blank = (): Spectrum => ({ re: new Float64Array(bins), im: new Float64Array(bins) });

function blockOf(left: Float32Array, right: Float32Array, from: number): Pair {
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const until = Math.min(left.length, from + block);
  for (let i = from; i < until; i++) {
    re[i - from] = left[i] as number;
    im[i - from] = right[i] as number;
  }
  fftOf(n).run(re, im);
  const [l, r] = [blank(), blank()];
  for (let k = 0; k < bins; k++) {
    const m = (n - k) % n;
    const kr = re[k] as number;
    const ki = im[k] as number;
    const mr = re[m] as number;
    const mi = im[m] as number;
    l.re[k] = (kr + mr) / 2;
    l.im[k] = (ki - mi) / 2;
    r.re[k] = (ki + mi) / 2;
    r.im[k] = (mr - kr) / 2;
  }
  return { left: l, right: r };
}

export function roomOf(left: Float32Array, right: Float32Array): Room {
  return { parts: Array.from({ length: Math.ceil(left.length / block) }, (_, p) => blockOf(left, right, p * block)), length: left.length };
}

function multiply(sum: Spectrum, a: Spectrum, b: Spectrum) {
  const { re, im } = sum;
  const { re: ar, im: ai } = a;
  const { re: br, im: bi } = b;
  for (let k = 0; k < bins; k++) {
    const x = ar[k] as number;
    const y = ai[k] as number;
    const u = br[k] as number;
    const v = bi[k] as number;
    re[k] = (re[k] as number) + x * u - y * v;
    im[k] = (im[k] as number) + x * v + y * u;
  }
}

export function convolve([left, right]: [Float32Array, Float32Array], { parts }: Room): [Float32Array, Float32Array] {
  const length = left.length;
  const outL = new Float32Array(length);
  const outR = new Float32Array(length);
  const blocks = Array.from({ length: Math.ceil(length / block) }, (_, b) => blockOf(left, right, b * block));
  for (let b = 0; b < blocks.length; b++) {
    const [l, r] = [blank(), blank()];
    for (let p = 0; p < parts.length && p <= b; p++) {
      const sound = blocks[b - p] as Pair;
      const room = parts[p] as Pair;
      multiply(l, sound.left, room.left);
      multiply(r, sound.right, room.right);
    }
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let k = 0; k < bins; k++) {
      const lr = l.re[k] as number;
      const li = l.im[k] as number;
      const rr = r.re[k] as number;
      const ri = r.im[k] as number;
      re[k] = lr - ri;
      im[k] = -(li + rr);
      if (k === 0 || k === block) continue;
      re[n - k] = lr + ri;
      im[n - k] = li - rr;
    }
    fftOf(n).run(re, im);
    const start = b * block;
    const until = Math.min(n, length - start);
    for (let i = 0; i < until; i++) {
      outL[start + i] = (outL[start + i] as number) + (re[i] as number) / n;
      outR[start + i] = (outR[start + i] as number) - (im[i] as number) / n;
    }
  }
  return [outL, outR];
}
