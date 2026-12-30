import { create } from "zustand";
import type { StudioDoc, StudioTrack } from "@runo/shared";
import { isHeard } from "../groups";
import { regionEnd, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { loadRegion } from "./assets";
import { gainNode } from "./fx-core";
import { activeEffects, isTuned } from "./graph";
import { hasPlugin } from "./plugins";
import { renderWet, sampleRate, wetStart } from "./render-stages";
import type { Handle } from "./schedule";
import { loadSources } from "./sources";
import { rooms, spansOf, splitting, tailOf, weigh, type Span } from "./spans";
import { stepLanes } from "./step-jobs";
import { followsNotes } from "./tune-knobs";

export type Piece = { from: number; to?: number; buffer: AudioBuffer };
export type Choice = { live: Set<string>; cold: Map<string, Piece>; until: number };

const heavy = 25;
const most = 45;
const lookahead = 20;
const quietEnd = 0.0001;
const warmSeconds = 1.5;
const quickSeconds = 14;
const spareSeconds = 5;
const spareBeats = 1;
const soonSeconds = 10;
const done = new Map<string, Piece>();
const quick = new Map<string, { key: string; from: number; to: number; buffer: AudioBuffer }>();
const prior = new Map<string, Piece>();
const stops = new Map<string, AbortController>();
const failed = new Set<string>();
const running = new Map<string, number>();
const waiting = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let watching = false;
let hurrying = false;
let near = 0;
let watched = "";

export const newChoice = (): Choice => ({ live: new Set(), cold: new Map(), until: 0 });
const bytesOf = (seconds: number) => seconds * sampleRate * 8;
const room = () => ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4) * 2 ** 26;
const worth = (track: StudioTrack) => (hasPlugin(track) ? track.regions.length > 0 && !splitting(track) : track.id !== watched && !(isTuned(track) && followsNotes(track)) && (isTuned(track) || activeEffects(track).some((e) => rooms[e.type])) && track.regions.length > 0 && !splitting(track));

const without = (track: StudioTrack, spans: Span[]) => {
  if (spans.length === 0) return track;
  const ids = new Set(spans.flatMap((s) => s.regions.map((r) => r.id)));
  return { ...track, regions: track.regions.filter((r) => !ids.has(r.id)) };
};

const idOf = (track: StudioTrack, span: Span) => (hasPlugin(track) ? span.spot : span.key);

function current({ key, spot, from }: Span, beat: number) {
  const whole = done.get(key);
  const part = quick.get(spot);
  const at = Math.max(beat, from);
  return whole ?? (part?.key === key && part.from <= at + 1e-6 && at < part.to ? part : undefined);
}

export function liveOnly(track: StudioTrack, doc: StudioDoc, choice: Choice) {
  if (done.size + quick.size + prior.size === 0 || !worth(track)) return track;
  return without(track, spansOf(track, doc).filter((s) => (done.has(s.key) || (hasPlugin(track) && (quick.has(s.spot) || prior.has(s.spot)))) && !choice.live.has(idOf(track, s))));
}

export function divide(track: StudioTrack, doc: StudioDoc, choice: Choice, from: number, to: number) {
  if (!watching || !worth(track)) return { pieces: [], track };
  const pieces: Piece[] = [];
  const cold = spansOf(track, doc).filter((s) => {
    const id = idOf(track, s);
    if (s.from < to && !choice.live.has(id) && !choice.cold.has(id)) {
      const best = hasPlugin(track) ? (current(s, from) ?? prior.get(s.spot)) : done.get(s.key);
      if (best) choice.cold.set(id, best);
      else choice.live.add(id);
    }
    const piece = choice.cold.get(id);
    if (piece) pieces.push(piece);
    return !!piece;
  });
  return { pieces, track: without(track, cold.filter((s) => s.to > from)) };
}

export function outdated(track: StudioTrack, doc: StudioDoc, choice: Choice, beat: number) {
  if (choice.cold.size + choice.live.size === 0) return false;
  const spans = spansOf(track, doc);
  const ids = new Set(spans.map((s) => idOf(track, s)));
  if ([...choice.cold.keys()].some((id) => !ids.has(id))) return true;
  if (!hasPlugin(track)) return false;
  return spans.some((s) => {
    const heard = choice.cold.get(s.spot);
    const now = current(s, beat);
    if (!heard) return choice.live.has(s.spot) && !!now;
    if (now || failed.has(s.key)) return now !== heard;
    const old = prior.get(s.spot);
    return heard.to !== undefined && beat > heard.to - spareBeats && !!old && old !== heard;
  });
}

function wanted(doc: StudioDoc) {
  const spb = secondsPerBeat(doc.bpm);
  const all = doc.tracks.filter(worth);
  const light = all.reduce((sum, t) => sum + (isHeard(doc, t) ? weigh(t) : 0), 0) < heavy;
  const able = light ? all.filter(hasPlugin) : all;
  const heard = able.filter((t) => isHeard(doc, t));
  const jobs = heard.flatMap((track) => {
    const tail = tailOf(track, doc);
    return spansOf(track, doc).map((span) => ({ track, span, tail, weight: weigh(track), end: span.to + tail / spb, size: bytesOf((span.to - span.from) * spb + tail) }));
  });
  const rank = (end: number) => (end > near ? 0 : 1);
  jobs.sort((a, b) => rank(a.end) - rank(b.end) || a.span.from - b.span.from || b.weight - a.weight);
  const spans = able.flatMap((t) => spansOf(t, doc));
  return { known: new Set(spans.map((s) => s.key)), spots: new Set(spans.map((s) => s.spot)), jobs: jobs.filter((j) => !failed.has(j.span.key)) };
}

export const usePluginTrouble = create<{ trouble: Record<string, string> }>(() => ({ trouble: {} }));
const arrivals = new Set<(trackId: string) => void>();

export function onArrival(hear: (trackId: string) => void) {
  arrivals.add(hear);
  return () => void arrivals.delete(hear);
}

export function tryAgain() {
  failed.clear();
  usePluginTrouble.setState({ trouble: {} });
  pump();
}

type Job = ReturnType<typeof wanted>["jobs"][number];

function trimmed(buffer: AudioBuffer, keep: number) {
  let last = Math.min(buffer.length, Math.ceil(keep * sampleRate));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    let i = data.length - 1;
    while (i > last && Math.abs(data[i] as number) < quietEnd) i--;
    last = Math.max(last, i);
  }
  const out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: Math.max(1, last), sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(0, last), c);
  return out;
}

function covered({ key, spot, from }: Span, spb: number) {
  const part = quick.get(spot);
  const at = Math.max(near, from);
  return done.has(key) || (part?.key === key && part.from <= at + 1e-6 && (part.to - at) * spb > spareSeconds);
}

function failedWith(err: unknown, { track, span }: Job) {
  failed.add(span.key);
  if (!hasPlugin(track)) return;
  prior.delete(span.spot);
  quick.delete(span.spot);
  usePluginTrouble.setState(({ trouble }) => ({ trouble: { ...trouble, [track.id]: err instanceof Error ? err.message : "The plugin did not work" } }));
  for (const hear of arrivals) hear(track.id);
}

function works(track: StudioTrack) {
  usePluginTrouble.setState(({ trouble: { [track.id]: _, ...trouble } }) => ({ trouble }));
  for (const hear of arrivals) hear(track.id);
}

async function freezePart(job: Job, doc: StudioDoc, spb: number) {
  const { track, span, tail } = job;
  const from = Math.max(span.from, near - warmSeconds / spb);
  const to = Math.min(span.to, from + quickSeconds / spb);
  const ends = to === span.to;
  const regions = span.regions.filter((r) => r.start < to && regionEnd(r) > from);
  try {
    await Promise.all([loadSources(track, doc), ...regions.filter((r) => r.kind === "audio" && r.assetId).map(loadRegion)]);
    const buffer = await renderWet({ ...track, regions }, { doc, from, to, spb, seconds: wetStart + (to - from) * spb + (ends ? tail : 0) });
    if (!watching) return;
    quick.set(span.spot, { key: span.key, from, to: ends ? Infinity : to, buffer });
    works(track);
  } catch (err) {
    failedWith(err, job);
  }
}

async function hurry() {
  if (!watching || hurrying) return;
  hurrying = true;
  try {
    for (;;) {
      const { doc } = useStudio.getState();
      if (!watching || !doc.tracks.some(hasPlugin)) return;
      const spb = secondsPerBeat(doc.bpm);
      const job = wanted(doc).jobs.find((j) => hasPlugin(j.track) && j.end > near && ahead(j, doc, soonSeconds / spb) && !covered(j.span, spb) && !(running.has(j.span.key) && isShort(j, spb)));
      if (!job) return;
      if (!isShort(job, spb)) await freezePart(job, doc, spb);
      else {
        running.set(job.span.key, job.size);
        await freeze(job, doc).finally(() => running.delete(job.span.key));
      }
      for (const check of [...waiting]) check();
    }
  } finally {
    hurrying = false;
    for (const check of [...waiting]) check();
  }
}

function ahead({ span }: Job, { cycle }: StudioDoc, beats: number) {
  return span.from < near + beats && !(cycle.on && near < cycle.end && span.from >= cycle.end);
}

const isShort = ({ span }: Job, spb: number) => (span.to - span.from) * spb < quickSeconds;

async function freeze(job: Job, doc: StudioDoc, signal?: AbortSignal) {
  const { track, span, tail } = job;
  const spb = secondsPerBeat(doc.bpm);
  const seconds = wetStart + (span.to - span.from) * spb;
  try {
    await Promise.all([loadSources(track, doc), ...span.regions.filter((r) => r.kind === "audio" && r.assetId).map(loadRegion)]);
    const buffer = await renderWet({ ...track, regions: span.regions }, { doc, from: span.from, to: span.to, spb, seconds: seconds + tail, signal });
    if (!watching) return;
    const piece = { from: span.from, buffer: trimmed(buffer, seconds) };
    done.set(span.key, piece);
    if (!hasPlugin(track)) return;
    prior.set(span.spot, piece);
    works(track);
  } catch (err) {
    if (!signal?.aborted) failedWith(err, job);
  }
}

function pump() {
  timer = null;
  if (!watching) return;
  const { doc } = useStudio.getState();
  const { known, spots, jobs } = wanted(doc);
  for (const key of done.keys()) if (!known.has(key)) done.delete(key);
  for (const spot of prior.keys()) if (!spots.has(spot)) prior.delete(spot);
  for (const [spot, { key }] of quick) if (!spots.has(spot) || done.has(key)) quick.delete(spot);
  let left = room() - [...running.values()].reduce((a, b) => a + b, 0);
  for (const { buffer } of new Set([...done.values(), ...prior.values()])) left -= buffer.length * 8;
  for (const job of jobs) {
    if (running.size >= stepLanes()) break;
    const { key } = job.span;
    if (done.has(key) || running.has(key) || job.size > left) continue;
    left -= job.size;
    running.set(key, job.size);
    const stop = new AbortController();
    stops.set(key, stop);
    void freeze(job, doc, stop.signal).finally(() => {
      running.delete(key);
      stops.delete(key);
      if (!timer) pump();
    });
  }
  for (const check of [...waiting]) check();
}

export function mustWait() {
  if (!watching) return false;
  const { doc } = useStudio.getState();
  const spb = secondsPerBeat(doc.bpm);
  const until = near + lookahead / spb;
  const open = wanted(doc).jobs.filter((j) => j.end > near && (hasPlugin(j.track) ? ahead(j, doc, spareSeconds / spb) && !covered(j.span, spb) : !done.has(j.span.key) && j.span.from < until));
  if (running.size === 0 && !hurrying) return false;
  if (open.some((j) => hasPlugin(j.track))) return true;
  return open.some((at) => open.reduce((sum, j) => sum + (j.span.from <= at.span.from && j.end > at.span.from ? j.weight : 0), 0) > most);
}

export function stayLive(id: string) {
  watched = id;
}

export function focusOn(beat: number) {
  near = beat;
  void hurry();
}

export function lightEnough() {
  if (timer) clearTimeout(timer);
  pump();
  void hurry();
  return new Promise<void>((resolve) => {
    const check = () => {
      if (mustWait()) return;
      waiting.delete(check);
      resolve();
    };
    waiting.add(check);
    check();
  });
}

export function watchTracks() {
  watching = true;
  const later = (wait: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(pump, wait);
  };
  let turning: ReturnType<typeof setTimeout> | null = null;
  const turned = () => {
    turning = null;
    const { known } = wanted(useStudio.getState().doc);
    for (const [key, stop] of stops) if (!known.has(key)) stop.abort();
    void hurry();
  };
  later(300);
  const off = useStudio.subscribe((s, p) => {
    if (s.doc === p.doc) return;
    later(1200);
    if (s.doc.tracks.some(hasPlugin)) turning ??= setTimeout(turned, 60);
  });
  return () => {
    off();
    watching = false;
    if (turning) clearTimeout(turning);
    for (const stop of stops.values()) stop.abort();
    if (timer) clearTimeout(timer);
    timer = null;
    near = 0;
    done.clear();
    quick.clear();
    prior.clear();
    failed.clear();
    for (const check of [...waiting]) check();
  };
}

export function playPieces(ctx: BaseAudioContext, out: AudioNode, pieces: Piece[], spb: number, from: number, to: number, fresh: boolean, timeOf: (beat: number) => number): Handle[] {
  return pieces.flatMap(({ from: start, buffer }) => {
    const late = from > start;
    const into = wetStart + (late ? (from - start) * spb : 0);
    if (start >= to || into >= buffer.duration || (late && !fresh)) return [];
    const time = timeOf(late ? from : start);
    const source = ctx.createBufferSource();
    const level = gainNode(ctx, late ? 0 : 1);
    if (late) {
      level.gain.setValueAtTime(0, time);
      level.gain.linearRampToValueAtTime(1, time + 0.005);
    }
    source.buffer = buffer;
    source.connect(level).connect(out);
    source.start(time, into);
    source.onended = () => level.disconnect();
    const stop = (at: number) => {
      level.gain.cancelScheduledValues(at);
      level.gain.setTargetAtTime(0, at, 0.006);
      source.stop(at + 0.05);
    };
    const kill = () => {
      source.stop();
      level.disconnect();
    };
    return [{ start: time, end: time + buffer.duration - into, rendered: true, stop, kill }];
  });
}
