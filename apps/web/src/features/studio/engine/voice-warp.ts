import type { StudioSungNote } from "@runo/shared";
import { applyGain, bell, bendRun, renderPitch, runFinder, shapeCurve, type Run } from "./voice-render";
import type { VoiceReading } from "./voice-read";
import { endOf, follows, lanesOf, placeOf, retimed, timeMap, type TimeMap } from "./voice-time";

type Source = { channels: Float32Array[]; mono: Float32Array; sampleRate: number; reading: VoiceReading };
type Zone = { from: number; to: number; level: number };

const n = (data: Float32Array, i: number) => data[i] as number;
const ease = (x: number) => n(bell, Math.round(2048 * Math.max(0, Math.min(1, x))));

function quietZone({ step, level }: VoiceReading, start: number, end: number): Zone {
  const guard = Math.min(0.012, (end - start) / 4);
  const a = Math.ceil((start + guard) / step);
  const b = Math.min(level.length - 1, Math.floor((end - guard) / step));
  const third = (end - start) / 3;
  if (b - a < 3) return { from: start + third, to: end - third, level: n(level, Math.max(0, Math.min(level.length - 1, a))) };
  const at = (i: number) => (n(level, Math.max(a, i - 1)) + n(level, i) + n(level, Math.min(b, i + 1))) / 3;
  let low = a;
  for (let i = a; i <= b; i++) if (at(i) < at(low)) low = i;
  const most = Math.max(at(low) * 1.8, 0.0015);
  let [from, to] = [low, low];
  while (from > a && at(from - 1) < most) from--;
  while (to < b && at(to + 1) < most) to++;
  return { from: from * step, to: Math.max(to, from + 1) * step, level: at(low) };
}

function fillGap(channels: Float32Array[], out: Float32Array[], [d0, d1]: [number, number], [s0, s1]: [number, number], zoneOf: () => Zone, sampleRate: number) {
  const size = out[0]?.length ?? 0;
  const [room, had] = [d1 - d0, s1 - s0];
  const lay = (pick: (k: number) => number, gain?: (k: number) => number, from = 0, to = room) =>
    out.forEach((o, ch) => {
      const c = channels[ch] as Float32Array;
      for (let k = Math.max(from, -d0); k < Math.min(to, size - d0); k++) o[d0 + k] = n(o, d0 + k) + (c[pick(k)] ?? 0) * (gain ? gain(k) : 1);
    });
  if (room <= 0) return;
  if (room === had) return lay((k) => s0 + k);
  if (had <= 0) return;
  const zone = zoneOf();
  const [q0, q1] = [Math.max(s0, Math.round(zone.from * sampleRate)), Math.min(s1, Math.round(zone.to * sampleRate))];
  if (room < had) {
    const cut = had - room;
    const spare = Math.max(0, q1 - q0 - cut);
    const [before, after] = [q0 - s0, s1 - q1];
    const left = Math.round(spare > 0 ? before + spare / 2 : (room * before) / Math.max(1, before + after));
    const fade = Math.round(Math.min(sampleRate * 0.006, left, room - left));
    lay((k) => s0 + k, (k) => Math.sqrt(1 - ease((k - left + fade) / (2 * fade || 1))), 0, left + fade);
    lay((k) => s0 + cut + k, (k) => Math.sqrt(ease((k - left + fade) / (2 * fade || 1))), left - fade);
    return;
  }
  const extra = room - had;
  const wide = Math.max(1, q1 - q0);
  const turns = 2 * Math.ceil(extra / (2 * wide));
  const width = extra / turns;
  const start = (q0 + q1) / 2 + width / 2 - s0;
  const loud = zone.level > 0.003;
  const near = (k: number) => Math.min(k - start, start + extra - k) / sampleRate;
  lay(
    (k) => {
      if (k <= start) return s0 + k;
      if (k >= start + extra) return s0 + k - extra;
      const turn = Math.floor((k - start) / width);
      const along = k - start - turn * width;
      return Math.round(s0 + start - (turn % 2 === 0 ? along : width - along));
    },
    loud ? (k) => 1 - ease((near(k) - 0.05) / 0.12) : undefined,
  );
}

type Span = { source: [number, number]; placed: [number, number] };

function warp(src: Source, lane: StudioSungNote[], { source, placed }: Span, alone: boolean) {
  const { channels, mono, sampleRate, reading } = src;
  const { step, notes } = reading;
  const base = Math.round(placed[0] * sampleRate);
  const total = Math.round(placed[1] * sampleRate) - base;
  const out = channels.map(() => new Float32Array(Math.max(1, total)));
  const held = alone ? lane.map((s, i) => ({ ...s, start: i === 0 ? s.start - 0.03 : s.start, end: i === lane.length - 1 ? s.end + 0.03 : s.end })) : lane;
  const curve = shapeCurve(reading, held);
  const seconds = timeMap(lane, [source[0], placed[0]], [source[1], placed[1]]);
  const place: TimeMap = { to: (x) => seconds.to(x / sampleRate) * sampleRate, from: (y) => seconds.from(y / sampleRate) * sampleRate };
  const find = runFinder(mono, sampleRate, reading, curve);
  const jump = step * sampleRate;
  const shifted = (x: number) => Math.round(place.to(x)) - Math.round(x);
  let [s0, d0] = [Math.round(source[0] * sampleRate), 0];
  const runs: Run[] = [];
  const gap = (s1: number, d1: number) => {
    fillGap(channels, out, [d0, d1], [s0, s1], () => quietZone(reading, s0 / sampleRate, s1 / sampleRate), sampleRate);
    [s0, d0] = [s1, d1];
  };
  const [first, final] = [Math.max(0, Math.round(source[0] / step)), Math.min(notes.length, Math.round(source[1] / step))];
  for (let a = first; a < final; a++) {
    if (!n(notes, a)) continue;
    let b = a;
    let busy = false;
    let [least, most] = [Infinity, -Infinity];
    for (; b < final && n(notes, b) > 0; b++) {
      if (curve.busy[b]) busy = true;
      const by = place.to(b * jump) - b * jump;
      least = Math.min(least, by);
      most = Math.max(most, by);
    }
    const [from, to] = [Math.max(s0, Math.round(a * jump)), Math.min(Math.round(b * jump), Math.round(source[1] * sampleRate))];
    const run = busy || most - least > 24 ? find(from, to, a, b) : null;
    if (run) {
      const start = Math.round(run.marks[0] as number);
      const end = Math.round(run.marks[run.marks.length - 1] as number);
      gap(start, start + shifted(start) - base);
      [s0, d0] = [end, end + shifted(end) - base];
      runs.push(run);
    } else {
      gap(from, from + shifted(from) - base);
      gap(to, to + shifted(from) - base);
    }
    a = b;
  }
  gap(Math.round(source[1] * sampleRate), total);
  for (const run of runs) bendRun(channels, out, base, run, place);
  return out;
}

function gains(out: Float32Array[], base: number, sampleRate: number, reading: VoiceReading, lane: StudioSungNote[]) {
  lane.forEach((s, i) => {
    if (!s.muted && s.gain === 0) return;
    let from = placeOf(s);
    let to = endOf(s);
    const [before, after] = [lane[i - 1], lane[i + 1]];
    if (after && follows(s, after)) to = placeOf(after);
    if (s.muted && !(before && follows(before, s))) from = Math.max(before ? endOf(before) : 0, from - Math.min(0.6, s.start - quietZone(reading, before?.end ?? 0, s.start).to));
    if (s.muted && !(after && follows(s, after))) to = Math.min(after ? placeOf(after) : Infinity, to + Math.min(0.3, quietZone(reading, s.end, after?.start ?? s.end + 1).from - s.end));
    applyGain(out, sampleRate, from - base / sampleRate, to - base / sampleRate, s.muted ? 0 : Math.pow(10, s.gain / 20));
  });
}

function clusters({ step, notes }: VoiceReading, lane: StudioSungNote[]) {
  const groups: StudioSungNote[][] = [];
  for (const s of lane) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    const quiet = () => last && !notes.subarray(Math.ceil(last.end / step) + 1, Math.floor(s.start / step) - 1).some((p) => p > 0);
    if (group && last && s.start - last.end < 0.8 && placeOf(s) - endOf(last) < 0.8 && quiet()) group.push(s);
    else groups.push([s]);
  }
  return groups;
}

function reachOf(reading: VoiceReading, group: StudioSungNote[]): Span {
  const { step, notes } = reading;
  const first = group[0] as StudioSungNote;
  const last = group[group.length - 1] as StudioSungNote;
  let a = Math.round(first.start / step);
  let b = Math.round(last.end / step);
  while (a > 0 && !n(notes, a - 1)) a--;
  while (b < notes.length && !n(notes, b)) b++;
  const lead = first.start - a * step > 0.015 ? Math.min(0.35, first.start - quietZone(reading, a * step, first.start).to) : 0;
  const tail = b * step - last.end > 0.015 ? Math.min(0.2, quietZone(reading, last.end, b * step).from - last.end) : 0;
  return { source: [first.start - lead, last.end + tail], placed: [placeOf(first) - lead, endOf(last) + tail] };
}

function layOver(out: Float32Array[], piece: Float32Array[], base: number, fade: number) {
  out.forEach((o, ch) => {
    const p = piece[ch] as Float32Array;
    for (let k = Math.max(0, -base); k < Math.min(p.length, o.length - base); k++) {
      const w = ease(Math.min(k + 1, p.length - k) / fade);
      o[base + k] = n(o, base + k) * (1 - w) + n(p, k) * w;
    }
  });
}

export function renderVoice(channels: Float32Array[], mono: Float32Array, sampleRate: number, reading: VoiceReading, sung: StudioSungNote[]) {
  const source = { channels, mono, sampleRate, reading };
  const lanes = lanesOf(sung);
  const own = lanes.get("") ?? [];
  lanes.delete("");
  const seconds = mono.length / sampleRate;
  const whole: Span = { source: [0, seconds], placed: [0, seconds] };
  const silent = own.length === 0 && lanes.size > 0;
  const out = silent ? channels.map((c) => new Float32Array(c.length)) : own.some(retimed) ? warp(source, own, whole, false) : renderPitch(channels, mono, sampleRate, reading, own);
  gains(out, 0, sampleRate, reading, own);
  for (const lane of lanes.values()) {
    for (const group of clusters(reading, lane.filter((s) => !s.muted))) {
      const span = reachOf(reading, group);
      const piece = warp(source, group, span, true);
      const base = Math.round(span.placed[0] * sampleRate);
      gains(piece, base, sampleRate, reading, group);
      layOver(out, piece, base, sampleRate * 0.012);
    }
  }
  return out;
}
