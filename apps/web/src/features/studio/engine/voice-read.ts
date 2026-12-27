import type { StudioSungNote } from "@runo/shared";

export type VoiceReading = { step: number; notes: Float32Array; level: Float32Array };
export type FoundNote = Pick<StudioSungNote, "start" | "end" | "pitch">;

const states = 6;
const window = 400;
const lowest = 65;
const highest = 1100;
const n = (data: Float32Array, i: number) => data[i] as number;

export function mixDown(channels: Float32Array[]) {
  const first = channels[0] as Float32Array;
  if (channels.length === 1) return first;
  const out = new Float32Array(first.length);
  for (const c of channels) for (let i = 0; i < out.length; i++) out[i] = n(out, i) + n(c, i) / channels.length;
  return out;
}

function refine(data: Float32Array, center: number, guess: number) {
  const times = Math.max(1, Math.min(4, Math.floor(700 / guess)));
  const middle = Math.round(guess * times);
  const reach = 2 + times;
  const sums = new Float64Array(reach * 2 + 1);
  let best = 0;
  for (let i = 0; i <= reach * 2; i++) {
    const lag = middle - reach + i;
    const a = Math.floor(center - (lag + 1024) / 2);
    if (a < 0 || a + 1024 + lag >= data.length) return guess;
    let sum = 0;
    for (let k = a; k < a + 1024; k += 2) {
      const d = n(data, k) - n(data, k + lag);
      sum += d * d;
    }
    sums[i] = sum;
    if (sum < (sums[best] as number)) best = i;
  }
  if (best === 0 || best === reach * 2) return guess;
  const [a, b, c] = [sums[best - 1] as number, sums[best] as number, sums[best + 1] as number];
  const bend = a + c - 2 * b;
  return (middle - reach + best + (bend > 0 ? (a - c) / (2 * bend) : 0)) / times;
}

export function readVoice(mono: Float32Array, sampleRate: number): VoiceReading {
  const slim = Math.max(1, Math.round(sampleRate / 12000));
  const rate = sampleRate / slim;
  const hop = Math.round(rate * (256 / 48000));
  const longest = Math.floor(rate / lowest);
  const shortest = Math.floor(rate / highest);
  const small = new Float32Array(Math.floor(mono.length / slim) + 1);
  let before = 0;
  for (let i = 0; i < small.length; i++) {
    let sum = 0;
    for (let k = 0; k < slim; k++) sum += mono[i * slim + k] ?? 0;
    small[i] = (sum + before) / (slim * 2);
    before = sum;
  }
  const count = Math.max(1, Math.ceil(small.length / hop));
  const level = new Float32Array(count);
  const lags = new Float32Array(count * states);
  const back = new Uint8Array(count * states);
  const used = new Uint8Array(count);
  const dips = new Float32Array(longest + 2);
  let totals = new Float64Array(states);
  for (let f = 0; f < count; f++) {
    const center = f * hop;
    let energy = 0;
    for (let k = Math.max(0, center - 60); k < Math.min(small.length, center + 60); k++) energy += n(small, k) ** 2;
    level[f] = Math.sqrt(energy / 120);
    const found: { lag: number; cost: number }[] = [{ lag: 0, cost: 0.32 }];
    const start = center - ((window + longest) >> 1);
    if (n(level, f) > 0.0009 && start > 0 && start + window + longest + 2 < small.length) {
      let running = 0;
      for (let lag = 1; lag <= longest + 1; lag++) {
        const a = Math.max(0, Math.floor(center - (lag + window) / 2));
        let sum = 0;
        for (let k = a, e = a + window, j = a + lag; k < e; k++, j++) {
          const d = n(small, k) - n(small, j);
          sum += d * d;
        }
        running += sum;
        dips[lag] = (sum * lag) / Math.max(1e-12, running);
      }
      for (let lag = shortest; lag <= longest; lag++) {
        const [a, b, c] = [n(dips, lag - 1), n(dips, lag), n(dips, lag + 1)];
        if (b > 0.55 || b > a || b >= c) continue;
        const bend = a + c - 2 * b;
        found.push({ lag: bend > 0 ? lag + (a - c) / (2 * bend) : lag, cost: b + 0.035 * Math.log2(lag / shortest) });
      }
      if (found.length > states) found.splice(1, found.length, ...found.slice(1).sort((x, y) => x.cost - y.cost).slice(0, states - 1));
    }
    const next = new Float64Array(states);
    let least = Infinity;
    found.forEach((s, i) => {
      let best = f === 0 ? 0 : Infinity;
      for (let p = 0; f > 0 && p < (used[f - 1] as number); p++) {
        const old = n(lags, (f - 1) * states + p);
        const move = old && s.lag ? Math.abs(Math.log2(old / s.lag)) * 1.1 : old || s.lag ? 0.14 : 0;
        const total = (totals[p] as number) + move;
        if (total >= best) continue;
        best = total;
        back[f * states + i] = p;
      }
      next[i] = best + s.cost;
      lags[f * states + i] = s.lag;
      least = Math.min(least, next[i] as number);
    });
    used[f] = found.length;
    totals = next.map((t) => t - least);
  }
  const notes = new Float32Array(count);
  let pick = 0;
  for (let i = 1; i < (used[count - 1] as number); i++) if ((totals[i] as number) < (totals[pick] as number)) pick = i;
  for (let f = count - 1; f >= 0; f--) {
    const lag = n(lags, f * states + pick);
    if (lag) notes[f] = 69 + 12 * Math.log2(sampleRate / refine(mono, (f * hop - 0.5) * slim, lag * slim) / 440);
    pick = back[f * states + pick] as number;
  }
  for (let a = 0; a < count; ) {
    let b = a;
    while (b < count && n(notes, b) > 0) b++;
    if (b > a && b - a < 7) notes.fill(0, a, b);
    a = b + 1;
  }
  return { step: (hop * slim) / sampleRate, notes, level };
}

export function smooth(data: Float32Array, from: number, to: number, reach: number) {
  const out = new Float32Array(to - from);
  let sum = 0;
  let a = from;
  let b = from;
  for (let i = from; i < to; i++) {
    const r = Math.min(reach, i - from, to - 1 - i);
    while (b <= i + r) sum += n(data, b++);
    while (a < i - r) sum -= n(data, a++);
    while (a > i - r) sum += n(data, --a);
    while (b > i + r + 1) sum -= n(data, --b);
    out[i - from] = sum / (r * 2 + 1);
  }
  return out;
}

export function middleOf(notes: Float32Array, from: number, to: number) {
  const edge = Math.floor((to - from) * 0.15);
  const inner = Array.from(notes.subarray(from + edge, to - edge)).sort((a, b) => a - b);
  const cut = Math.floor(inner.length * 0.2);
  const kept = inner.slice(cut, inner.length - cut);
  return kept.reduce((sum, x) => sum + x, 0) / Math.max(1, kept.length);
}

const exact = (x: number) => Math.round(x * 1e4) / 1e4;

export const sungFrom = (reading: VoiceReading): StudioSungNote[] =>
  findNotes(reading).map((f, i) => ({ id: `s${i}`, start: exact(f.start), end: exact(f.end), pitch: exact(f.pitch), shift: 0, drift: 1, vibrato: 1, formant: 0, gain: 0, muted: false, move: 0, stretch: 1, lane: "" }));

export function loudOf({ step, level }: VoiceReading, note: Pick<StudioSungNote, "start" | "end">) {
  let loud = 0;
  for (let f = Math.round(note.start / step); f < note.end / step; f++) loud = Math.max(loud, level[f] ?? 0);
  return loud;
}

export function findNotes({ step, notes, level }: VoiceReading): FoundNote[] {
  let x = 0;
  let y = 0;
  for (const p of notes) {
    if (!p) continue;
    x += Math.cos(2 * Math.PI * p);
    y += Math.sin(2 * Math.PI * p);
  }
  const tuning = Math.atan2(y, x) / (2 * Math.PI);
  const hold = 0.1 / step;
  const found: FoundNote[] = [];
  const keep = (from: number, to: number) => found.push({ start: from * step, end: to * step, pitch: middleOf(notes, from, to) });
  for (let a = 0; a < notes.length; a++) {
    if (!n(notes, a)) continue;
    let b = a;
    while (b < notes.length && n(notes, b) > 0) b++;
    const curve = smooth(notes, a, b, Math.round(0.055 / step));
    const low = Math.floor(curve.reduce((m, v) => Math.min(m, v), 999) - tuning) - 1;
    const size = Math.ceil(curve.reduce((m, v) => Math.max(m, v), 0) - tuning) + 2 - low;
    let cost = new Float64Array(size);
    const from = new Int16Array(curve.length * size);
    for (let i = 0; i < curve.length; i++) {
      let best = 0;
      for (let s = 1; s < size; s++) if ((cost[s] as number) < (cost[best] as number)) best = s;
      const jump = (cost[best] as number) + hold * 0.5;
      const next = new Float64Array(size);
      for (let s = 0; s < size; s++) {
        const stay = cost[s] as number;
        from[i * size + s] = i > 0 && jump < stay ? best : s;
        next[s] = Math.min(stay, i > 0 ? jump : stay) + Math.min(1.5, Math.abs(n(curve, i) - tuning - low - s));
      }
      cost = next;
    }
    let s = 0;
    for (let i = 1; i < size; i++) if ((cost[i] as number) < (cost[s] as number)) s = i;
    const edges = [b];
    for (let i = curve.length - 1; i > 0; i--) {
      const p = from[i * size + s] as number;
      if (p !== s) edges.push(a + i);
      s = p;
    }
    edges.push(a);
    edges.reverse();
    const reach = Math.round(0.09 / step);
    for (let e = edges.length - 1; e > 0; e--) {
      const [start, end] = [edges[e - 1] as number, edges[e] as number];
      for (let i = start + reach; i < end - reach; i++) {
        const here = n(level, i);
        let left = 0;
        let right = 0;
        let bottom = true;
        for (let k = 1; k <= reach; k++) {
          left = Math.max(left, n(level, i - k));
          right = Math.max(right, n(level, i + k));
          if (n(level, i - k) < here || n(level, i + k) < here) bottom = false;
        }
        if (bottom && here < Math.min(left, right) * 0.4) edges.splice(e, 0, i);
      }
    }
    edges.sort((p, q) => p - q);
    const short = Math.round(0.055 / step);
    for (let e = 1; e < edges.length - 1; ) {
      const size0 = (edges[e] as number) - (edges[e - 1] as number);
      const last = e === edges.length - 2 && (edges[e + 1] as number) - (edges[e] as number) < short;
      if (size0 < short || last) edges.splice(e, 1);
      else e++;
    }
    for (let e = 1; e < edges.length; e++) keep(edges[e - 1] as number, edges[e] as number);
    a = b;
  }
  return found;
}
