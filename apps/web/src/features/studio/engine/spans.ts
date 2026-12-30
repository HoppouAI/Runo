import type { StudioDoc, StudioRegion, StudioTrack } from "@runo/shared";
import { regionEnd, secondsPerBeat } from "../model";
import { splitOf } from "./assets";
import { effectValues } from "./effects";
import { hallTail } from "./fx-rack";
import { activeEffects, isTuned } from "./graph";
import { hasPlugin, pluginVoice } from "./plugins";
import { riserBeats } from "./riser";
import { quietSeconds, slowSeconds } from "./sleep";
import { sourcesOf } from "./sources";
import { followsNotes, isTuneLane, tuneOptions } from "./tune-knobs";

export type Span = { key: string; spot: string; from: number; to: number; regions: StudioRegion[] };

const joinSeconds = 2;
const memo = new WeakMap<StudioTrack, { look: string; spans: Span[] }>();
export const rooms: Record<string, (v: Record<string, number>) => number> = {
  reverb: ({ size = 0 }) => 0.4 + Math.pow(size / 100, 1.7) * 7,
  plate: ({ decay = 0 }) => decay,
  shimmer: ({ size = 0 }) => 2 + (size / 100) * 6,
  roomy: () => 0.7,
  hall: ({ size = 0 }) => hallTail(size),
};

export const weigh = (track: StudioTrack) => (isTuned(track) ? 4 : 0) + activeEffects(track).reduce((sum, e) => sum + (rooms[e.type] ? 8 : 1), 0);
export const splitting = (track: StudioTrack) => track.regions.some((r) => splitOf(r));

export function tailOf(track: StudioTrack, doc: StudioDoc) {
  const effects = activeEffects(track).map((e) => ({ type: e.type, values: effectValues(e) }));
  const space = effects.reduce((sum, e) => sum + (rooms[e.type]?.(e.values) ?? 0), 0);
  const slow = slowSeconds(track, doc);
  const echo = Math.max(0, quietSeconds(track, doc) - 1.2 - slow);
  const feedback = Math.max(0, ...effects.map((e) => (e.values.feedback ?? 0) / 100));
  return Math.min(15, (hasPlugin(track) ? 4 : 0) + 0.5 + slow + space * 1.2 + echo * (feedback > 0 ? Math.min(20, Math.ceil(-3 / Math.log10(Math.min(0.95, feedback)))) : 1));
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

export function spansOf(track: StudioTrack, doc: StudioDoc) {
  const { cycle, bpm } = doc;
  const edge = cycle.on ? cycle.end : Infinity;
  const guide = isTuned(track) && followsNotes(track) ? doc.tracks.find((t) => t.id === track.tune.follow)?.regions : undefined;
  const heard = sourcesOf(track, doc).map((t) => [t.regions, t.patterns, t.swing].map((x) => (typeof x === "object" ? nameOf(x) : x)).join());
  const look = `${guide ? nameOf(guide) : ""}|${heard.join(";")}|${bpm}|${doc.beatsPerBar}|${doc.key}|${doc.scale}`;
  const seen = `${look}|${edge}`;
  const hit = memo.get(track);
  if (hit?.look === seen) return hit.spans;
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
  const parts = track.regions.flatMap((whole) => {
    const end = regionEnd(whole);
    if (whole.start >= edge || end <= edge) return [{ from: whole.start, to: end, region: whole }];
    const before = { from: whole.start, to: edge, region: { ...whole, length: edge - whole.start, fadeOut: 0 } };
    return hasPlugin(track) ? [before, { from: edge, to: end, region: whole }] : [before];
  });
  for (const { from, to, region } of parts.sort((a, b) => a.from - b.from)) {
    const last = spans[spans.length - 1];
    const joins = last && (from - last.to) * spb < joinSeconds && !(last.from < edge && from >= edge);
    if (joins) {
      last.regions.push(region);
      last.to = Math.max(last.to, to);
    } else spans.push({ key: "", spot: "", from, to, regions: [region] });
  }
  const early = riserBeats(track, doc);
  if (early > 0) for (const span of spans) span.from = Math.max(span.from >= edge ? edge : 0, span.from - early);
  for (const span of spans) span.spot = `${track.id}|${look}|${span.from}|${span.to}`;
  for (const span of spans) span.key = `${sound}${span.from}` + JSON.stringify(span.regions.map((r) => ({ ...r, id: "", name: "", takes: [], take: "" })));
  memo.set(track, { look: seen, spans });
  return spans;
}
