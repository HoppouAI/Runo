import { mean, rate, type Stereo } from "./measure";

const step = 480;
const stepSeconds = step / rate;
const at = (data: ArrayLike<number>, i: number) => data[i] as number;

export function levelsOf([left, right]: Stereo) {
  return Float32Array.from({ length: Math.floor(left.length / step) }, (_, f) => {
    let sum = 0;
    for (let i = f * step; i < (f + 1) * step; i++) sum += (at(left, i) + at(right, i)) ** 2;
    return 10 * Math.log10(sum / step / 4 + 1e-9);
  });
}

const topOf = (levels: Float32Array) => [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0;

export function lagBetween(a: Stereo, b: Stereo, most = 4) {
  const [x, y] = [a, b].map((s) => {
    const levels = levelsOf(s);
    const floor = topOf(levels) - 35;
    const held = levels.map((l) => Math.max(l, floor));
    const middle = mean(held);
    return held.map((l) => l - middle);
  }) as [Float32Array, Float32Array];
  const reach = Math.round(most / stepSeconds);
  let best = { like: -1, lag: 0 };
  for (let lag = -reach; lag <= reach; lag++) {
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = Math.max(0, -lag); i < Math.min(x.length, y.length - lag); i += 2) {
      const p = at(x, i);
      const q = at(y, i + lag);
      xy += p * q;
      xx += p * p;
      yy += q * q;
    }
    const like = xy / Math.sqrt(xx * yy + 1e-9);
    if (like > best.like) best = { like, lag };
  }
  return { like: best.like, seconds: best.lag * stepSeconds };
}

export function busiest(sound: Stereo, seconds: number, count: number, within: { from: number; to: number }[] = []) {
  const levels = levelsOf(sound);
  const size = Math.round(seconds / stepSeconds);
  if (levels.length <= size * 1.2) return [{ from: 0, to: sound[0].length / rate }];
  const allowed = within.map(({ from, to }) => [Math.floor(from / stepSeconds), Math.ceil(to / stepSeconds)] as const);
  const top = topOf(within.length ? Float32Array.from(allowed.flatMap(([from, to]) => [...levels.subarray(from, to)])) : levels);
  const spots: { from: number; score: number }[] = [];
  for (let f = 0; f + size <= levels.length; f += Math.round((within.length ? 0.1 : 0.5) / stepSeconds)) {
    if (within.length && !allowed.some(([from, to]) => f >= from && f + size <= to)) continue;
    const part = levels.subarray(f, f + size);
    const sung = part.reduce((sum, l) => sum + (l > top - 25 ? 1 : 0), 0) / size;
    spots.push({ from: f * stepSeconds, score: Math.min(sung, 0.88) - Math.max(0, top - 6 - topOf(part)) * 0.03 });
  }
  spots.sort((a, b) => b.score - a.score);
  const picked: number[] = [];
  for (const s of spots) if (picked.length < count && picked.every((p) => Math.abs(p - s.from) >= seconds)) picked.push(s.from);
  return picked.sort((a, b) => a - b).map((from) => ({ from, to: from + seconds }));
}

export function cutOut([left, right]: Stereo, spans: { from: number; to: number }[], shift = 0): Stereo {
  const fade = 240;
  const lengths = spans.map((s) => Math.round((s.to - s.from) * rate));
  const total = lengths.reduce((a, b) => a + b, 0);
  const out: Stereo = [new Float32Array(total), new Float32Array(total)];
  let to = 0;
  spans.forEach((span, k) => {
    const length = at(lengths, k);
    const start = Math.round((span.from + shift) * rate);
    for (let i = 0; i < length; i++) {
      const gain = Math.min(1, i / fade, (length - 1 - i) / fade);
      out[0][to + i] = (left[start + i] ?? 0) * gain;
      out[1][to + i] = (right[start + i] ?? 0) * gain;
    }
    to += length;
  });
  return out;
}

export function lowPass(sound: Stereo, hz: number): Stereo {
  const run = (data: Float32Array, q: number) => {
    const w = (2 * Math.PI * hz) / rate;
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    const b1 = (1 - Math.cos(w)) / a0;
    const b0 = b1 / 2;
    const a1 = (-2 * Math.cos(w)) / a0;
    const a2 = (1 - alpha) / a0;
    const out = new Float32Array(data.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i++) {
      const x = at(data, i);
      const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      out[i] = y;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
    }
    return out;
  };
  const deep = (data: Float32Array) => [0.5062, 0.5612, 0.7071, 1.1013, 3.1962].reduce(run, data);
  return [deep(sound[0]), deep(sound[1])];
}
