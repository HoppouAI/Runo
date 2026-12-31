import type { StudioDoc, StudioEffect, StudioTrack } from "@runo/shared";
import { dbToGain, regionEnd, secondsPerBeat } from "../model";
import { loadRegion, readBuffer, regionBuffer } from "./assets";
import type { DrumKey } from "./drums";
import { effectDef } from "./effects";
import { loadMuse } from "./muse";
import { regionEvents } from "./schedule";
import { findNotes, loudOf } from "./voice-read";

export type HitBand = "all" | "low" | "mid" | "high";
export type Hit = { beat: number; length: number; level: number; pitch: number; drum?: DrumKey; band?: HitBand };
type Onset = { time: number; length: number; level: number; pitch?: number };

const hop = 240;
const apart = 12;
const bands: [HitBand, number, number][] = [["all", 0, 0], ["low", 0, 130], ["mid", 700, 4500], ["high", 7000, 0]];
const onsets = new WeakMap<AudioBuffer, Record<HitBand, Onset[]>>();
const sung = new WeakMap<AudioBuffer, Onset[]>();
const memo = new WeakMap<StudioTrack, Record<string, { look: string; hits: Hit[] }>>();

export const sourceOf = (track: StudioTrack, effect: StudioEffect, doc: StudioDoc) => (effect.state && effect.state !== track.id ? doc.tracks.find((t) => t.id === effect.state) : undefined);

function levelsOf(buffer: AudioBuffer, from: number, to: number) {
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0);
  const pole = (hertz: number) => 1 - Math.exp((-2 * Math.PI * hertz) / buffer.sampleRate);
  const [under, over] = [from ? pole(from) : 0, to ? pole(to) : 1];
  const levels = new Float32Array(Math.ceil(left.length / hop));
  let [a, b, c, d] = [0, 0, 0, 0];
  for (let i = 0; i < left.length; i++) {
    const x = ((left[i] as number) + (right[i] as number)) / 2;
    a += under * (x - a);
    b += under * (a - b);
    c += over * (x - b - c);
    d += over * (c - d);
    const size = Math.abs(d);
    const at = (i / hop) | 0;
    if (size > (levels[at] as number)) levels[at] = size;
  }
  return levels;
}

function onsetsIn(levels: Float32Array, sampleRate: number) {
  const found: Onset[] = [];
  const top = levels.reduce((most, x) => Math.max(most, x), 0);
  if (top < 0.001) return found;
  let last = -apart;
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i] as number;
    if (level < top * 0.03 || i - last < apart) continue;
    let calm = i < 4 ? 0 : Infinity;
    for (let k = Math.max(0, i - 5); k < i; k++) calm = Math.min(calm, levels[k] as number);
    if (level < calm * 2) continue;
    let peak = level;
    let end = i + 1;
    while (end < levels.length && (levels[end] as number) > peak * 0.25) peak = Math.max(peak, levels[end++] as number);
    found.push({ time: (i * hop) / sampleRate, length: ((end - i) * hop) / sampleRate, level: Math.max(...levels.subarray(i, i + 8)) / top });
    last = i;
  }
  return found;
}

function heardIn(buffer: AudioBuffer) {
  const hit = onsets.get(buffer);
  if (hit) return hit;
  const made = Object.fromEntries(bands.map(([band, from, to]) => [band, onsetsIn(levelsOf(buffer, from, to), buffer.sampleRate)])) as Record<HitBand, Onset[]>;
  onsets.set(buffer, made);
  return made;
}

async function readNotes(buffer: AudioBuffer) {
  if (sung.has(buffer)) return;
  const reading = await readBuffer(buffer);
  const notes = reading ? findNotes(reading).map((f) => ({ time: f.start, length: f.end - f.start, level: loudOf(reading, f), pitch: Math.round(f.pitch) })) : [];
  sung.set(buffer, notes.length > 0 ? notes : heardIn(buffer).all);
}

const wantsNotes = (effect: StudioEffect) => !!effectDef(effect.type)?.source?.notes;
const hasNotes = (track: StudioTrack) => track.type === "instrument" || (track.type === "sampler" && track.samplerMode === "keys");

export function hitsOf(source: StudioTrack, doc: StudioDoc, notes = false): Hit[] {
  const look = `${doc.bpm}|${doc.beatsPerBar}`;
  const kept = memo.get(source) ?? {};
  const known = kept[notes ? "notes" : "hits"];
  if (known?.look === look) return known.hits;
  const spb = secondsPerBeat(doc.bpm);
  let whole = true;
  const hits = source.regions.flatMap((region): Hit[] => {
    const end = regionEnd(region);
    if (region.kind !== "audio") return regionEvents(source, region, doc.beatsPerBar, region.start, end).map((e) => ({ beat: e.beat, length: e.length, level: e.velocity, pitch: hasNotes(source) ? e.pitch : 0, drum: e.drum }));
    const buffer = regionBuffer(region);
    const pitched = buffer && sung.get(buffer);
    if (buffer && notes && !pitched) void readNotes(buffer);
    if (!buffer || (notes && !pitched)) {
      whole = false;
      return [];
    }
    const heard: [HitBand, Onset[]][] = notes ? [["all", pitched ?? []]] : bands.map(([band]) => [band, heardIn(buffer)[band]]);
    const loud = Math.min(1, dbToGain(region.gain));
    const turns = region.loop ? Math.ceil(region.length / region.loop) : 1;
    return Array.from({ length: turns }, (_, k) =>
      heard.flatMap(([band, found]) =>
        found.flatMap((o): Hit[] => {
          const into = (o.time - region.offset) / spb;
          const beat = region.start + k * region.loop + into;
          if (into < 0 || (region.loop && into >= region.loop) || beat >= end) return [];
          return [{ beat, length: Math.min(end - beat, o.length / spb), level: o.level * loud, pitch: o.pitch ?? 0, band }];
        }),
      ),
    ).flat();
  });
  hits.sort((a, b) => a.beat - b.beat || a.pitch - b.pitch);
  if (whole) memo.set(source, { ...kept, [notes ? "notes" : "hits"]: { look, hits } });
  return hits;
}

export const sourcesOf = (track: StudioTrack, doc: StudioDoc) => (track.effectsOn ? [...new Set(track.effects.flatMap((e) => (e.on ? (sourceOf(track, e, doc) ?? []) : [])))] : []);

const sounds = (track: StudioTrack) => track.regions.filter((r) => r.kind === "audio" && r.assetId);
const noteSources = (track: StudioTrack, doc: StudioDoc) => sourcesOf({ ...track, effects: track.effects.filter(wantsNotes) }, doc);

export function sourcesReady(track: StudioTrack, doc: StudioDoc) {
  if (!sourcesOf(track, doc).every((t) => sounds(t).every(regionBuffer))) return false;
  const waiting = noteSources(track, doc).flatMap((t) => sounds(t).flatMap((r) => regionBuffer(r) ?? [])).filter((buffer) => !sung.has(buffer));
  for (const buffer of waiting) void readNotes(buffer);
  return waiting.length === 0;
}

export async function loadSources(track: StudioTrack, doc: StudioDoc) {
  await Promise.allSettled([loadMuse(track), ...sourcesOf(track, doc).flatMap((t) => sounds(t).map(loadRegion))]);
  await Promise.allSettled(noteSources(track, doc).flatMap((t) => sounds(t).map((r) => loadRegion(r).then(readNotes))));
}
