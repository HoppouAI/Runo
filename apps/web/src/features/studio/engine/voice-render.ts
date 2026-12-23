import type { StudioSungNote } from "@runo/shared";
import { smooth, type VoiceReading } from "./voice-read";

const n = (data: Float32Array, i: number) => data[i] as number;
export const bends = (s: StudioSungNote) => Math.abs(s.shift) > 0.004 || Math.abs(s.drift - 1) > 0.01 || Math.abs(s.vibrato - 1) > 0.01;
export const touched = (s: StudioSungNote) => bends(s) || s.formant !== 0 || s.gain !== 0 || s.muted;

const bell = Float32Array.from({ length: 2050 }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * Math.min(i, 2048)) / 2048));

export function shapeCurve({ step, notes }: VoiceReading, sung: StudioSungNote[]) {
  const by = new Float32Array(notes.length);
  const throat = new Float32Array(notes.length);
  const busy = new Uint8Array(notes.length);
  for (const s of sung) {
    if (!bends(s) && s.formant === 0) continue;
    const a = Math.max(0, Math.round(s.start / step));
    const b = Math.min(notes.length, Math.round(s.end / step));
    for (let i = a; i < b; ) {
      if (!n(notes, i)) {
        i++;
        continue;
      }
      let e = i;
      while (e < b && n(notes, e) > 0) e++;
      const slow = smooth(notes, i, e, Math.round(0.11 / step));
      for (let k = i; k < e; k++) {
        const drift = n(slow, k - i) - s.pitch;
        const fast = n(notes, k) - n(slow, k - i);
        by[k] = s.shift + drift * (s.drift - 1) + fast * (s.vibrato - 1);
        throat[k] = s.formant;
        busy[k] = 1;
      }
      i = e;
    }
  }
  const reach = Math.round(0.028 / step);
  for (let a = 0; a < notes.length; a++) {
    if (!n(notes, a)) continue;
    let b = a;
    while (b < notes.length && n(notes, b) > 0) b++;
    for (let i = a + 1; i < b; i++) {
      if (Math.abs(n(by, i) - n(by, i - 1)) < 0.12 && n(throat, i) === n(throat, i - 1)) continue;
      const from = Math.max(a, i - reach);
      const to = Math.min(b, i + reach);
      const [p, q] = [n(by, from), n(by, to - 1)];
      const [u, v] = [n(throat, from), n(throat, to - 1)];
      for (let k = from; k < to; k++) {
        const w = n(bell, Math.round(((k - from + 0.5) / (to - from)) * 2048));
        by[k] = p + (q - p) * w;
        throat[k] = u + (v - u) * w;
        busy[k] = 1;
      }
      i = to;
    }
    a = b;
  }
  return { by, throat, busy };
}

function read(data: Float32Array, pos: number) {
  const i = Math.floor(pos);
  if (i < 1 || i + 2 >= data.length) return 0;
  const f = pos - i;
  const [a, b, c, d] = [n(data, i - 1), n(data, i), n(data, i + 1), n(data, i + 2)];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

function placeMarks(mono: Float32Array, from: number, to: number, periodAt: (at: number) => number) {
  let peak = from;
  const first = periodAt(from);
  for (let i = from; i < Math.min(to, from + first * 3); i++) if (Math.abs(n(mono, i)) > Math.abs(n(mono, peak))) peak = i;
  const walk = (start: number, way: 1 | -1) => {
    const out: number[] = [];
    let at = start;
    for (;;) {
      const period = periodAt(at);
      const middle = Math.round(at + way * period);
      if (middle <= from || middle >= to || middle - period < 1 || middle + period + 2 >= mono.length) return out;
      const reach = Math.max(2, Math.round(period * 0.1));
      const half = Math.round(period * 0.6);
      let best = -Infinity;
      let shift = 0;
      const here = Math.round(at);
      const scores = new Float64Array(reach * 2 + 1);
      for (let s = -reach; s <= reach; s++) {
        let sum = 0;
        let energy = 1e-9;
        for (let k = -half; k <= half; k += 2) {
          const x = mono[middle + s + k] ?? 0;
          sum += x * (mono[here + k] ?? 0);
          energy += x * x;
        }
        const score = sum / Math.sqrt(energy);
        scores[s + reach] = score;
        if (score > best) {
          best = score;
          shift = s;
        }
      }
      let fine = shift;
      if (Math.abs(shift) < reach) {
        const [a, b, c] = [scores[shift + reach - 1] as number, best, scores[shift + reach + 1] as number];
        const bend = a + c - 2 * b;
        if (bend < 0) fine += (a - c) / (2 * bend);
      }
      at = middle + fine;
      out.push(at);
    }
  };
  return [...walk(peak, -1).reverse(), peak, ...walk(peak, 1)];
}

function bendRun(channels: Float32Array[], out: Float32Array[], marks: number[], shiftAt: (at: number) => number, throatAt: (at: number) => number) {
  const first = marks[0] as number;
  const last = marks[marks.length - 1] as number;
  const lead = (marks[1] as number) - first;
  const tail = last - (marks[marks.length - 2] as number);
  const a = Math.max(0, Math.ceil(first - lead));
  const b = Math.min(out[0]?.length ?? 0, Math.floor(last + tail));
  const wet = channels.map(() => new Float32Array(b - a));
  let i = 0;
  for (let to = first; to <= last + 0.5; ) {
    while (i < marks.length - 1 && Math.abs((marks[i + 1] as number) - to) <= Math.abs((marks[i] as number) - to)) i++;
    const at = marks[i] as number;
    const left = at - (marks[i - 1] ?? at - lead);
    const right = (marks[i + 1] ?? at + tail) - at;
    const shift = shiftAt(to);
    const ratio = Math.pow(2, shift / 12);
    const throat = Math.pow(2, throatAt(to) / 12);
    const gain = Math.sqrt(throat / ratio);
    const from = Math.max(a, Math.ceil(to - left / throat));
    const end = Math.min(b, Math.ceil(to + right / throat));
    channels.forEach((c, ch) => {
      const w = wet[ch] as Float32Array;
      for (let k = from; k < end; k++) {
        const u = (k - to) * throat;
        const g = n(bell, Math.round(2048 * Math.max(0, u < 0 ? 1 + u / left : 1 - u / right)));
        w[k - a] = n(w, k - a) + gain * g * read(c, at + u);
      }
    });
    let next = right / ratio;
    if (Math.abs(shift) < 0.03 && i + 1 < marks.length) next += clampTo((marks[i + 1] as number) - to - next, right * 0.06);
    to += Math.max(8, next);
  }
  channels.forEach((c, ch) => {
    const o = out[ch] as Float32Array;
    const w = wet[ch] as Float32Array;
    for (let k = a; k < b; k++) {
      const dry = k < first ? 1 - n(bell, Math.round(2048 * Math.max(0, 1 - (first - k) / lead))) : k > last ? 1 - n(bell, Math.round(2048 * Math.max(0, 1 - (k - last) / tail))) : 0;
      o[k] = n(c, k) * dry + n(w, k - a);
    }
  });
}

const clampTo = (x: number, most: number) => Math.max(-most, Math.min(most, x));

export function renderVoice(channels: Float32Array[], mono: Float32Array, sampleRate: number, reading: VoiceReading, sung: StudioSungNote[]) {
  const out = channels.map((c) => c.slice());
  const { step, notes } = reading;
  const { by, throat, busy } = shapeCurve(reading, sung);
  const jump = step * sampleRate;
  const frame = (at: number) => Math.max(0, Math.min(notes.length - 1, Math.round(at / jump)));
  const between = (data: Float32Array, at: number) => {
    const x = Math.max(0, Math.min(notes.length - 1.001, at / jump));
    const i = Math.floor(x);
    return n(data, i) + (n(data, i + 1) - n(data, i)) * (x - i);
  };
  for (let a = 0; a < notes.length; a++) {
    if (!n(notes, a)) continue;
    let b = a;
    while (b < notes.length && n(notes, b) > 0) b++;
    for (let i = a; i < b; i++) {
      if (!busy[i]) continue;
      let e = i;
      for (let quiet = 0; e < b && quiet < 24; e++) quiet = busy[e] ? 0 : quiet + 1;
      const from = Math.round(Math.max(a, i - 4) * jump);
      const to = Math.round(e * jump);
      const periodAt = (at: number) => {
        const f = Math.max(a, Math.min(b - 1, frame(at)));
        return sampleRate / (440 * Math.pow(2, (n(notes, f) - 69) / 12));
      };
      const marks = placeMarks(mono, from, to, periodAt);
      if (marks.length > 3) bendRun(channels, out, marks, (at) => between(by, at), (at) => between(throat, at));
      i = e;
    }
    a = b;
  }
  const ramp = Math.round(sampleRate * 0.008);
  for (const s of sung) {
    if (!s.muted && s.gain === 0) continue;
    const gain = s.muted ? 0 : Math.pow(10, s.gain / 20);
    const from = Math.round(s.start * sampleRate);
    const to = Math.round(s.end * sampleRate);
    for (const o of out) {
      for (let k = Math.max(0, from - ramp); k < Math.min(o.length, to + ramp); k++) {
        const w = Math.min(1, (k - from + ramp) / (ramp * 2), (to + ramp - k) / (ramp * 2));
        o[k] = n(o, k) * (1 + (gain - 1) * n(bell, Math.round(2048 * Math.max(0, w))));
      }
    }
  }
  return out;
}
