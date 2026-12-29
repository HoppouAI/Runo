import { create } from "zustand";
import type { StudioDoc, StudioRegion, StudioTrack } from "@runo/shared";
import { isHeard } from "../groups";
import { regionEnd, secondsPerBeat } from "../model";
import { useStudio } from "../studio-store";
import { loadRegion, splitOf } from "./assets";
import { effectValues } from "./effects";
import { gainNode } from "./fx-core";
import { hallTail } from "./fx-rack";
import { activeEffects, isTuned } from "./graph";
import { hasPlugin, pluginVoice } from "./plugins";
import { renderWet, sampleRate, wetStart } from "./render-stages";
import type { Handle } from "./schedule";
import { quietSeconds } from "./sleep";
import { stepLanes } from "./step-jobs";
import { followsNotes, isTuneLane, tuneOptions } from "./tune-knobs";

type Span = { key: string; from: number; to: number; regions: StudioRegion[] };
export type Piece = { from: number; buffer: AudioBuffer };
export type Choice = { live: Set<string>; cold: Set<string>; until: number };

const joinSeconds = 2;
const heavy = 25;
const most = 45;
const lookahead = 20;
const quietEnd = 0.0001;
const rooms: Record<string, (v: Record<string, number>) => number> = {
  reverb: ({ size = 0 }) => 0.4 + Math.pow(size / 100, 1.7) * 7,
  plate: ({ decay = 0 }) => decay,
  shimmer: ({ size = 0 }) => 2 + (size / 100) * 6,
  roomy: () => 0.7,
  hall: ({ size = 0 }) => hallTail(size),
};

const done = new Map<string, Piece>();
const failed = new Set<string>();
const running = new Map<string, number>();
const memo = new WeakMap<StudioTrack, { look: string; spans: Span[] }>();
const waiting = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let watching = false;
let near = 0;
let watched = "";

export const newChoice = (): Choice => ({ live: new Set(), cold: new Set(), until: 0 });
const bytesOf = (seconds: number) => seconds * sampleRate * 8;
const room = () => ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4) * 2 ** 26;
const weigh = (track: StudioTrack) => (isTuned(track) ? 4 : 0) + activeEffects(track).reduce((sum, e) => sum + (rooms[e.type] ? 8 : 1), 0);
const splitting = (track: StudioTrack) => track.regions.some((r) => splitOf(r));
const worth = (track: StudioTrack) => (hasPlugin(track) ? track.regions.length > 0 && !splitting(track) : track.id !== watched && !(isTuned(track) && followsNotes(track)) && (isTuned(track) || activeEffects(track).some((e) => rooms[e.type])) && track.regions.length > 0 && !splitting(track));

function tailOf(track: StudioTrack, doc: StudioDoc) {
  const effects = activeEffects(track).map((e) => ({ type: e.type, values: effectValues(e) }));
  const space = effects.reduce((sum, e) => sum + (rooms[e.type]?.(e.values) ?? 0), 0);
  const echo = Math.max(0, quietSeconds(track, doc) - 1.2);
  const feedback = Math.max(0, ...effects.map((e) => (e.values.feedback ?? 0) / 100));
  return Math.min(15, (hasPlugin(track) ? 4 : 0) + 0.5 + space * 1.2 + echo * (feedback > 0 ? Math.min(20, Math.ceil(-3 / Math.log10(Math.min(0.95, feedback)))) : 1));
}

const names = new WeakMap<object, number>();
let named = 0;
function nameOf(thing: object) {
  const name = names.get(thing) ?? ++named;
  names.set(thing, name);
  return name;
}

const shorts = new Map<string, string>();
function shortOf(state: string) {
  const known = shorts.get(state);
  if (known) return known;
  if (shorts.size > 50) shorts.clear();
  const name = `state${++named}`;
  shorts.set(state, name);
  return name;
}

function spansOf(track: StudioTrack, doc: StudioDoc) {
  const { cycle, bpm } = doc;
  const edge = cycle.on ? cycle.end : Infinity;
  const guide = isTuned(track) && followsNotes(track) ? doc.tracks.find((t) => t.id === track.tune.follow)?.regions : undefined;
  const look = `${guide ? nameOf(guide) : ""}|${bpm}|${doc.beatsPerBar}|${doc.key}|${doc.scale}|${edge}`;
  const hit = memo.get(track);
  if (hit?.look === look) return hit.spans;
  const spb = secondsPerBeat(bpm);
  const moves = Object.entries(track.automation).filter(([key, points]) => (key.startsWith("fx:") || isTuneLane(key) || key === "blend") && points.length > 0);
  const sound = JSON.stringify([
    bpm,
    doc.beatsPerBar,
    track.id,
    track.type === "audio" ? 0 : [track.type, track.instrument, track.patterns, track.pads, track.swing, track.samplerMode],
    look,
    [pluginVoice(track) ?? [], ...activeEffects(track)].flat().map((e) => [e.id, e.type, e.params, e.state ? shortOf(e.state) : ""]),
    isTuned(track) ? tuneOptions(track, doc, false) : 0,
    track.blend,
    moves,
  ]);
  const spans: Span[] = [];
  for (const whole of [...track.regions].sort((a, b) => a.start - b.start)) {
    const crosses = whole.start < edge && regionEnd(whole) > edge;
    const region = crosses ? { ...whole, length: edge - whole.start, fadeOut: 0 } : whole;
    const last = spans[spans.length - 1];
    const joins = last && (region.start - last.to) * spb < joinSeconds && !(last.from < edge && region.start >= edge);
    if (joins) {
      last.regions.push(region);
      last.to = Math.max(last.to, regionEnd(region));
    } else spans.push({ key: "", from: region.start, to: regionEnd(region), regions: [region] });
  }
  for (const span of spans) span.key = sound + JSON.stringify(span.regions.map((r) => ({ ...r, id: "", name: "", takes: [], take: "" })));
  memo.set(track, { look, spans });
  return spans;
}

const without = (track: StudioTrack, spans: Span[]) => {
  if (spans.length === 0) return track;
  const ids = new Set(spans.flatMap((s) => s.regions.map((r) => r.id)));
  return { ...track, regions: track.regions.filter((r) => !ids.has(r.id)) };
};

export function liveOnly(track: StudioTrack, doc: StudioDoc, choice: Choice) {
  if (done.size === 0 || !worth(track)) return track;
  return without(track, spansOf(track, doc).filter((s) => done.has(s.key) && !choice.live.has(s.key)));
}

export function divide(track: StudioTrack, doc: StudioDoc, choice: Choice, to: number) {
  if (!watching || !worth(track)) return { pieces: [], track };
  const cold = spansOf(track, doc).filter((s) => {
    if (s.from < to && !choice.live.has(s.key) && !choice.cold.has(s.key)) choice[done.has(s.key) ? "cold" : "live"].add(s.key);
    return choice.cold.has(s.key);
  });
  return { pieces: cold.flatMap((s) => done.get(s.key) ?? []), track: without(track, cold) };
}

export function outdated(track: StudioTrack, doc: StudioDoc, choice: Choice) {
  if (choice.cold.size === 0) return false;
  const keys = new Set(spansOf(track, doc).map((s) => s.key));
  return [...choice.cold].some((key) => !keys.has(key));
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
  return { known: new Set(able.flatMap((t) => spansOf(t, doc).map((s) => s.key))), jobs: jobs.filter((j) => !failed.has(j.span.key)) };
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

async function freeze({ track, span, tail }: Job, doc: StudioDoc) {
  const spb = secondsPerBeat(doc.bpm);
  const seconds = wetStart + (span.to - span.from) * spb;
  try {
    await Promise.all(span.regions.filter((r) => r.kind === "audio" && r.assetId).map(loadRegion));
    const buffer = await renderWet({ ...track, regions: span.regions }, { doc, from: span.from, to: span.to, spb, seconds: seconds + tail });
    if (!watching) return;
    done.set(span.key, { from: span.from, buffer: trimmed(buffer, seconds) });
    if (!hasPlugin(track)) return;
    usePluginTrouble.setState(({ trouble: { [track.id]: _, ...trouble } }) => ({ trouble }));
    for (const hear of arrivals) hear(track.id);
  } catch (err) {
    failed.add(span.key);
    if (hasPlugin(track)) usePluginTrouble.setState(({ trouble }) => ({ trouble: { ...trouble, [track.id]: err instanceof Error ? err.message : "The plugin did not work" } }));
  }
}

function pump() {
  timer = null;
  if (!watching) return;
  const { doc } = useStudio.getState();
  const { known, jobs } = wanted(doc);
  for (const key of done.keys()) if (!known.has(key)) done.delete(key);
  let left = room() - [...running.values()].reduce((a, b) => a + b, 0);
  for (const { buffer } of done.values()) left -= buffer.length * 8;
  for (const job of jobs) {
    if (running.size >= stepLanes()) break;
    const { key } = job.span;
    if (done.has(key) || running.has(key) || job.size > left) continue;
    left -= job.size;
    running.set(key, job.size);
    void freeze(job, doc).finally(() => {
      running.delete(key);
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
  const open = wanted(doc).jobs.filter((j) => !done.has(j.span.key) && j.end > near && j.span.from < until);
  if (running.size === 0) return false;
  if (open.some((j) => hasPlugin(j.track))) return true;
  return open.some((at) => open.reduce((sum, j) => sum + (j.span.from <= at.span.from && j.end > at.span.from ? j.weight : 0), 0) > most);
}

export function stayLive(id: string) {
  watched = id;
}

export function focusOn(beat: number) {
  near = beat;
}

export function lightEnough() {
  if (timer) clearTimeout(timer);
  pump();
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
  later(300);
  const off = useStudio.subscribe((s, p) => {
    if (s.doc !== p.doc) later(1200);
  });
  return () => {
    off();
    watching = false;
    if (timer) clearTimeout(timer);
    timer = null;
    near = 0;
    done.clear();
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
    return [{ start: time, end: time + buffer.duration - into, stop, kill }];
  });
}
