import { bpmLimits, keyRoots, type NoteGrid, type StudioDoc, type StudioTrack } from "@runo/shared";
import { isKit } from "../engine/kit-notes";
import { soundNow } from "../engine/muse";
import { regionEvents } from "../engine/schedule";
import type { ProjectPart } from "../exports";
import { isHeard } from "../groups";
import { findRegion, minorish, regionEnd } from "../model";

export type NoteFacts = { from: "file" | "track" | "ear"; plays: number; start: number; grid: Omit<NoteGrid, "seconds"> | null };

type Part = { track: StudioTrack; regions: StudioTrack["regions"] };

const majorProfile = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const minorProfile = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const majorMiss = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const minorMiss = [0, 1, 0, 0, 1, 0, 1, 0, 0, 0.6, 0, 0.6];
const shorterBars: Record<number, number> = { 6: 3, 8: 4, 9: 3, 12: 4, 16: 4 };

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const isNotes = (track: StudioTrack) => track.type === "instrument" && !isKit(soundNow(track.instrument));
const isDrums = (track: StudioTrack) => track.type === "drums" || (track.type === "instrument" && isKit(soundNow(track.instrument)));
const onlyNotes = ({ track, regions }: Part) => isNotes(track) && regions.length > 0 && regions.every((r) => r.kind === "midi");

function partsOf(doc: StudioDoc, kind: ProjectPart["kind"], id: string): Part[] {
  const found = kind === "clip" ? findRegion(doc, id) : null;
  if (found) return [{ track: found.track, regions: [found.region] }];
  if (kind === "clip") return [];
  if (kind === "track") return doc.tracks.filter((t) => t.id === id).map((track) => ({ track, regions: track.regions }));
  return doc.tracks.filter((t) => t.regions.length > 0 && isHeard(doc, t) && !isDrums(t)).map((track) => ({ track, regions: track.regions }));
}

const fewNotes = 12;
const lateBy = 0.08;

function onBeat(starts: number[], bpm: number) {
  const beats = starts.toSorted((a, b) => a - b).filter((beat, i, all) => i === 0 || beat - all[i - 1]! > 0.05);
  if (beats.length < fewNotes) return true;
  const enough = Math.max(0.15, 1.8 / Math.sqrt(beats.length));
  return [1, 1 / 2, 1 / 3, 1 / 4].some((step) => {
    const turn = (2 * Math.PI) / step;
    const x = beats.reduce((sum, beat) => sum + Math.cos(beat * turn), 0) / beats.length;
    const y = beats.reduce((sum, beat) => sum + Math.sin(beat * turn), 0) / beats.length;
    return Math.hypot(x, y) >= enough && Math.abs((Math.atan2(y, x) / turn) * (60 / bpm)) <= lateBy;
  });
}

function tempoInFile(parts: Part[]) {
  const all = parts.flatMap((p) => p.regions);
  const first = all[0]?.ownTempo;
  return first && all.every((r) => r.ownTempo?.bpm === first.bpm && r.ownTempo.beats === first.beats) ? first : null;
}

const keyText = (tonic: number, minor: boolean) => `${keyRoots[mod12(tonic)]}:${minor ? "minor" : "major"}`;

function keyOf(doc: StudioDoc, notes: { pitch: number; length: number }[]) {
  if (doc.key !== null) return keyText(doc.key, minorish(doc.scale));
  const weights = new Array<number>(12).fill(0);
  for (const n of notes) weights[mod12(n.pitch)]! += n.length;
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const swing = Math.hypot(...weights.map((w) => w - total / 12)) || 1;
  let best = { score: -Infinity, tonic: 0, minor: false };
  for (const minor of [false, true]) {
    const profile = minor ? minorProfile : majorProfile;
    const mean = profile.reduce((a, b) => a + b, 0) / 12;
    const size = Math.hypot(...profile.map((p) => p - mean));
    for (let tonic = 0; tonic < 12; tonic++) {
      const fit = weights.reduce((sum, w, pc) => sum + w * (profile[mod12(pc - tonic)]! - mean), 0) / (size * swing);
      const outside = weights.reduce((sum, w, pc) => sum + w * (minor ? minorMiss : majorMiss)[mod12(pc - tonic)]!, 0) / total;
      const score = fit - outside * 3;
      if (score > best.score + 1e-9) best = { score, tonic, minor };
    }
  }
  return keyText(best.tonic, best.minor);
}

export function noteFacts(doc: StudioDoc, kind: ProjectPart["kind"], id: string): NoteFacts | undefined {
  const parts = partsOf(doc, kind, id);
  if (parts.length === 0 || !parts.every(onlyNotes)) return undefined;
  const notes = parts.flatMap(({ track, regions }) => regions.flatMap((r) => regionEvents(track, r, doc.beatsPerBar, r.start, regionEnd(r))));
  if (notes.length === 0) return undefined;
  const first = parts.flatMap((p) => p.regions).reduce((a, b) => (b.start < a.start ? b : a));
  const own = tempoInFile(parts);
  const plays = own?.bpm ?? doc.bpm;
  if (!own && !onBeat(notes.map((n) => n.beat), plays)) return { from: "ear", plays, start: kind === "mix" ? 0 : first.start, grid: null };
  const bar = own?.beats || doc.beatsPerBar;
  const origin = own ? first.start - first.offset : 0;
  const upTo = kind === "mix" ? Math.min(bar - 1e-3, first.start) : first.start;
  const start = Math.max(0, origin + Math.floor((upTo - origin) / bar + 1e-6) * bar);
  let bpm = plays;
  while (bpm > bpmLimits.max) bpm /= 2;
  while (bpm < bpmLimits.min) bpm *= 2;
  return { from: own ? "file" : "track", plays, start, grid: { bpm, beats: shorterBars[bar] ?? bar, key: keyOf(doc, notes) } };
}
