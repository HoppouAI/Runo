import { museGrand, StudioPad, StudioRegion, StudioTrack, studioColors, studioNoteNames, type StudioDoc, type StudioNote, type StudioPoint, type StudioScale, type StudioTrackType } from "@runo/shared";

export const uid = () => crypto.randomUUID().slice(0, 13);

export const dbToGain = (db: number) => (db <= -60 ? 0 : Math.pow(10, db / 20));
export const gainToDb = (gain: number) => (gain <= 0.001 ? -60 : 20 * Math.log10(gain));
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const formatDb = (db: number) => (db <= -60 ? "-inf" : `${db > 0.04 ? "+" : ""}${db.toFixed(1)} dB`);

export const secondsPerBeat = (bpm: number) => 60 / bpm;

export const trackLabels: Record<StudioTrackType, string> = { audio: "Voice/Audio", instrument: "Instrument", drums: "Drum Machine", sampler: "Sampler" };

const scaleSteps: Record<StudioScale, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  blues: [0, 3, 5, 6, 7, 10],
  wholeTone: [0, 2, 4, 6, 8, 10],
  diminished: [0, 2, 3, 5, 6, 8, 9, 11],
};

export const scaleLabels: Record<StudioScale, string> = { chromatic: "Chromatic", major: "Major", minor: "Minor", majorPentatonic: "Major Pentatonic", minorPentatonic: "Minor Pentatonic", harmonicMinor: "Harmonic Minor", melodicMinor: "Melodic Minor", dorian: "Dorian", phrygian: "Phrygian", lydian: "Lydian", mixolydian: "Mixolydian", locrian: "Locrian", blues: "Blues", wholeTone: "Whole Tone", diminished: "Diminished" };

export function scaleNotes(key: number, scale: StudioScale) {
  return new Set(scaleSteps[scale].map((s) => (s + key) % 12));
}

export const minorish = (scale: StudioScale) => !scaleSteps[scale].includes(4);

export const noteName = (pitch: number) => `${studioNoteNames[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
export const noteFrequency = (pitch: number) => 440 * Math.pow(2, (pitch - 69) / 12);

export type GridSize = "smart" | "bar" | "1/2" | "1/2T" | "1/4" | "1/4T" | "1/8" | "1/8T" | "1/16" | "1/16T" | "1/32" | "1/32T";
export const gridSizes: GridSize[] = ["smart", "bar", "1/2", "1/2T", "1/4", "1/4T", "1/8", "1/8T", "1/16", "1/16T", "1/32", "1/32T"];

export function gridBeats(grid: GridSize, beatsPerBar: number, pxPerBeat: number): number {
  if (grid === "bar") return beatsPerBar;
  if (grid === "smart") {
    if (pxPerBeat < 6) return beatsPerBar;
    if (pxPerBeat < 28) return 1;
    if (pxPerBeat < 60) return 0.5;
    if (pxPerBeat < 140) return 0.25;
    return 0.125;
  }
  const triplet = grid.endsWith("T");
  const base = 4 / Number(grid.replace("T", "").split("/")[1]);
  return triplet ? (base * 2) / 3 : base;
}

export const snapTo = (beat: number, grid: number) => Math.round(beat / grid) * grid;

export function tint(color: string, amount: number, toward = [255, 248, 235]) {
  const mixed = [1, 3, 5].map((at, i) => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - amount) + (toward[i] as number) * amount));
  return `rgb(${mixed.join(",")})`;
}

export function nextColor(doc: StudioDoc) {
  const used = studioColors.map((c) => doc.tracks.filter((t) => t.color === c).length);
  return studioColors[used.indexOf(Math.min(...used))] ?? studioColors[0];
}

export function newTrack(doc: StudioDoc, type: StudioTrackType, patch: Partial<StudioTrack> = {}): StudioTrack {
  const base = StudioTrack.parse({ id: uid(), type, name: trackLabels[type], color: nextColor(doc) });
  if (type === "instrument") base.instrument = museGrand;
  if (type === "drums") base.instrument = "kit-boom";
  if (type === "sampler") base.pads = Array.from({ length: 16 }, () => StudioPad.parse({}));
  return { ...base, ...patch };
}

export function newRegion(patch: Pick<StudioRegion, "kind" | "name" | "start" | "length"> & Partial<StudioRegion>): StudioRegion {
  return { ...StudioRegion.parse({ id: uid(), kind: patch.kind, name: patch.name, start: patch.start, length: patch.length }), ...patch };
}

export const newNote = (pitch: number, start: number, length: number, velocity = 0.8): StudioNote => ({ id: uid(), pitch, start, length, velocity });

export const labeled = (name: string, label: string) => `${name.slice(0, 197 - label.length)} (${label})`;

export const regionEnd =(r: StudioRegion) => r.start + r.length;

export function docLength(doc: StudioDoc) {
  return doc.tracks.reduce((max, t) => t.regions.reduce((m, r) => Math.max(m, regionEnd(r)), max), 0);
}

export function findRegion(doc: StudioDoc, id: string) {
  for (const track of doc.tracks) {
    const region = track.regions.find((r) => r.id === id);
    if (region) return { track, region };
  }
  return null;
}

export function sliceRegion(region: StudioRegion, at: number, spb: number): [StudioRegion, StudioRegion] | null {
  const cut = at - region.start;
  if (cut <= 0.01 || cut >= region.length - 0.01) return null;
  const left: StudioRegion = { ...region, length: cut, fadeIn: Math.min(region.fadeIn, cut), fadeOut: 0 };
  const right: StudioRegion = { ...region, id: uid(), start: at, length: region.length - cut, fadeIn: 0, fadeOut: Math.min(region.fadeOut, region.length - cut) };
  if (region.loop > 0) {
    const phase = cut % region.loop;
    if (cut <= region.loop) left.loop = 0;
    if (phase > 0.01) {
      const rest = region.loop - phase;
      if (right.length <= rest + 0.01) {
        right.loop = 0;
        right.offset = region.offset + phase * (region.kind === "audio" ? spb : 1);
      } else return null;
    }
    return [left, right];
  }
  right.offset = region.offset + cut * (region.kind === "audio" ? spb : 1);
  return [left, right];
}

export function cutOut(region: StudioRegion, from: number, to: number, spb: number): StudioRegion[] {
  const end = regionEnd(region);
  if (end <= from + 0.01 || region.start >= to - 0.01) return [region];
  const kept: StudioRegion[] = [];
  if (region.start < from - 0.01) kept.push({ ...region, length: from - region.start, loop: region.loop && from - region.start > region.loop ? region.loop : 0, fadeOut: 0 });
  const after = end > to + 0.1 ? sliceRegion(region, to, spb)?.[1] : undefined;
  if (after) kept.push(after);
  return kept;
}

export const dbToPos = (db: number) => (db <= -60 ? 0 : 1 - Math.pow((6 - Math.min(6, db)) / 66, 1 / 1.8));
export const posToDb = (pos: number) => (pos <= 0.004 ? -60 : 6 - 66 * Math.pow(1 - pos, 1.8));

export type PosScale = { toPos: (value: number) => number; fromPos: (pos: number) => number };
const straight: PosScale = { toPos: (v) => v, fromPos: (p) => p };
export const faderScale: PosScale = { toPos: dbToPos, fromPos: posToDb };
export const panScale: PosScale = { toPos: (v) => (1 - v) / 2, fromPos: (p) => 1 - p * 2 };

export const knobScale = ({ min, max, log }: { min: number; max: number; log?: boolean }): PosScale =>
  log ? { toPos: (v) => Math.log(v / min) / Math.log(max / min), fromPos: (p) => min * Math.pow(max / min, p) } : { toPos: (v) => (v - min) / (max - min), fromPos: (p) => min + (max - min) * p };

export function automationAt(points: StudioPoint[], beat: number, fallback: number, { toPos, fromPos } = straight) {
  if (points.length === 0) return fallback;
  const first = points[0] as StudioPoint;
  if (beat <= first.beat) return first.value;
  for (let i = 1; i < points.length; i++) {
    const b = points[i] as StudioPoint;
    if (beat > b.beat) continue;
    const a = points[i - 1] as StudioPoint;
    if (b.beat === a.beat || a.value === b.value) return b.value;
    if (a.hold) return beat === b.beat ? b.value : a.value;
    const from = toPos(a.value);
    return fromPos(from + ((toPos(b.value) - from) * (beat - a.beat)) / (b.beat - a.beat));
  }
  return (points[points.length - 1] as StudioPoint).value;
}

export function retempo(doc: StudioDoc, bpm: number): StudioDoc {
  const scale = bpm / doc.bpm;
  return {
    ...doc,
    bpm,
    tracks: doc.tracks.map((t) => ({
      ...t,
      regions: t.regions.map((r) => (r.kind === "audio" ? { ...r, length: r.length * scale, loop: r.loop * scale, fadeIn: r.fadeIn * scale, fadeOut: r.fadeOut * scale } : r)),
    })),
  };
}

export function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  return `${String(m).padStart(2, "0")}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;
}

export function formatBars(beat: number, beatsPerBar: number) {
  const bar = Math.floor(beat / beatsPerBar + 1e-6);
  const inBar = beat - bar * beatsPerBar;
  return `${bar + 1}.${Math.floor(inBar + 1e-6) + 1}.${Math.floor((inBar % 1) * 4 + 1e-6) + 1}`;
}
