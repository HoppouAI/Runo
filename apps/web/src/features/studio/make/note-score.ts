import { bpmLimits, flashVocalRegister, yue2AbcMax, type StudioDoc, type StudioTrack } from "@runo/shared";
import { isKit } from "../engine/kit-notes";
import { soundNow } from "../engine/muse";
import { regionEvents } from "../engine/schedule";
import type { ProjectPart } from "../exports";
import { isHeard } from "../groups";
import { findRegion, minorish, regionEnd } from "../model";

export type NoteScore = { sung: string; played: string };

type Note = { at: number; end: number; pitch: number };
type Part = { track: StudioTrack; regions: StudioTrack["regions"] };
type Chord = { root: number; quality: string };
type Key = { fifths: number; minor: boolean };

const chordShapes: [string, number[]][] = [
  ["", [0, 4, 7]],
  ["m", [0, 3, 7]],
  ["7", [0, 4, 7, 10]],
  ["maj7", [0, 4, 7, 11]],
  ["m7", [0, 3, 7, 10]],
  ["sus4", [0, 5, 7]],
  ["sus2", [0, 2, 7]],
  ["dim", [0, 3, 6]],
  ["aug", [0, 4, 8]],
  ["m7b5", [0, 3, 6, 10]],
  ["dim7", [0, 3, 6, 9]],
];
const majorProfile = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const minorProfile = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const majorMiss = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const minorMiss = [0, 1, 0, 0, 1, 0, 1, 0, 0, 0.6, 0, 0.6];
const naturals:Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const noteLengths = [48, 32, 24, 16, 12, 8, 6, 4, 3, 2, 1];
const shorterBars: Record<number, number> = { 6: 3, 8: 4, 9: 3, 12: 4, 16: 4 };
const barsPerLine = 4;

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

export const barBefore = (doc: StudioDoc, beat: number) => Math.floor(beat / doc.beatsPerBar + 1e-6) * doc.beatsPerBar;

function stepsFor(starts: number[], ends: number[]) {
  const off = (beat: number, steps: number) => Math.abs(beat * steps - Math.round(beat * steps)) / steps;
  const loose = starts.reduce((sum, beat) => sum + off(beat, 4), 0) / starts.length;
  return loose > 0.03 || [...starts, ...ends].some((beat) => off(beat, 4) > 0.1 && off(beat, 8) < 0.002) ? 8 : 4;
}

const holdsOn = (notes: Note[]) => {
  let layered = 0;
  let held: Note[] = [];
  for (const note of [...notes].sort((a, b) => a.at - b.at)) {
    held = held.filter((o) => o.end > note.at);
    if (held.some((o) => o.end - note.at > (o.end - o.at) * 0.35 && (o.at === note.at || o.end - note.at > 1))) layered++;
    held.push(note);
  }
  return layered > notes.length * 0.15;
};

function topLine(notes: Note[], layered: boolean) {
  const line: Note[] = [];
  const sorted = [...notes].sort((a, b) => a.at - b.at || b.pitch - a.pitch);
  for (const note of sorted) {
    const last = line.at(-1);
    if (last?.at === note.at) continue;
    if (last && last.end > note.at) {
      if (layered && note.pitch < last.pitch && last.end - note.at > 1) continue;
      last.end = note.at;
    }
    line.push({ ...note });
  }
  if (!layered) return line;
  const middle = line.map((n) => n.pitch).sort((a, b) => a - b)[Math.floor(line.length / 2)] ?? 0;
  return line.filter((n) => n.pitch >= middle - 12);
}

function leadFirst(tracks: Note[][]) {
  const rank = (notes: Note[]) => {
    const line = topLine(notes, holdsOn(notes));
    const spread = line.reduce((sum, n) => sum + n.pitch, 0) / line.length;
    return spread + (holdsOn(notes) ? 0 : 12) + Math.min(12, new Set(line.map((n) => n.pitch)).size);
  };
  return tracks.map((notes) => ({ notes, rank: rank(notes) })).sort((a, b) => b.rank - a.rank).map((t) => t.notes);
}

function weigh(notes: Note[], from: number, to: number) {
  const weights = new Array<number>(12).fill(0);
  let lowest = Infinity;
  for (const n of notes) {
    const held = Math.min(n.end, to) - Math.max(n.at, from);
    if (held <= 0) continue;
    weights[mod12(n.pitch)]! += held;
    lowest = Math.min(lowest, n.pitch);
  }
  return { weights, lowest, total: weights.reduce((a, b) => a + b, 0) };
}

function keyOf(doc: StudioDoc, notes: Note[]): Key {
  const fifthsOf = (major: number) => (mod12(major * 7) > 6 ? mod12(major * 7) - 12 : mod12(major * 7));
  if (doc.key !== null) return { fifths: fifthsOf(doc.key + (minorish(doc.scale) ? 3 : 0)), minor: minorish(doc.scale) };
  const { weights, total } = weigh(notes, -Infinity, Infinity);
  const middle = total / 12;
  const swing = Math.hypot(...weights.map((w) => w - middle)) || 1;
  let best = { score: -Infinity, tonic: 0, minor: false };
  for (const minor of [false, true]) {
    const profile = minor ? minorProfile : majorProfile;
    const mean = profile.reduce((a, b) => a + b, 0) / 12;
    const size = Math.hypot(...profile.map((p) => p - mean));
    for (let tonic = 0; tonic < 12; tonic++) {
      const fit = weights.reduce((sum, w, pc) => sum + w * (profile[mod12(pc - tonic)]! - mean), 0) / (size * swing);
      const outside = weights.reduce((sum, w, pc) => sum + w * (minor ? minorMiss : majorMiss)[mod12(pc - tonic)]!, 0) / (total || 1);
      const score = fit - outside * 3;
      if (score > best.score + 1e-9) best = { score, tonic, minor };
    }
  }
  return { fifths: fifthsOf(best.tonic + (best.minor ? 3 : 0)), minor: best.minor };
}

function spell(pitchClass: number, lowest: number) {
  let place = lowest;
  while (mod12(place * 7) !== pitchClass) place++;
  return { letter: "FCGDAEB"[(((place + 1) % 7) + 7) % 7]!, sharps: Math.floor((place + 1) / 7) };
}

function nameOf(pitchClass: number, lowest: number) {
  const { letter, sharps } = spell(pitchClass, lowest);
  return letter + (sharps < 0 ? "b".repeat(-sharps) : "#".repeat(sharps));
}

const keyName = ({ fifths, minor }: Key) => `${nameOf(mod12((minor ? fifths + 3 : fifths) * 7), minor ? fifths + 3 : fifths)}${minor ? "m" : ""}`;

function chordIn(notes: Note[], from: number, to: number, { fifths }: Key): { chord: Chord | null; fit: number; heard: boolean } {
  const { weights, lowest, total } = weigh(notes, from, to);
  const present = weights.map((w) => w > total * 0.05);
  if (present.filter(Boolean).length < 2 || total <= 0) return { chord: null, fit: 0, heard: total > 0 };
  const inKey = new Set(Array.from({ length: 7 }, (_, i) => mod12((fifths - 1 + i) * 7)));
  let best = { fit: -Infinity, chord: null as Chord | null };
  for (let root = 0; root < 12; root++) {
    for (const [quality, shape] of chordShapes) {
      const tones = shape.map((s) => mod12(root + s));
      const inside = tones.reduce((sum, pc) => sum + weights[pc]!, 0) / total;
      const missing = tones.filter((pc) => !present[pc]).length;
      const fit = inside - missing * 0.14 - (shape.length - 3) * 0.04 - (quality.startsWith("sus") ? 0.03 : 0) + (root === mod12(lowest) ? 0.1 : 0) + (tones.every((pc) => inKey.has(pc)) ? 0.03 : 0);
      if (fit > best.fit) best = { fit, chord: { root, quality } };
    }
  }
  return { ...best, heard: true };
}

function chordsOf(notes: Note[], bars: number, barSize: number, key: Key) {
  const names: string[] = [];
  let last = "";
  const name = ({ chord, heard }: ReturnType<typeof chordIn>) => {
    last = chord ? nameOf(chord.root, key.fifths - 5) + chord.quality : heard ? last : "";
    return last;
  };
  for (let bar = 0; bar < bars; bar++) {
    const [from, half] = [bar * barSize, barSize / 2];
    const whole = chordIn(notes, from, from + barSize, key);
    const split = barSize % 8 === 0 ? [chordIn(notes, from, from + half, key), chordIn(notes, from + half, from + barSize, key)] : [];
    const apart = split.length === 2 && split.every((s) => s.chord) && (split[0]!.fit + split[1]!.fit) / 2 > whole.fit + 0.12;
    const first = name(apart ? split[0]! : whole);
    names.push(first, apart ? name(split[1]!) : first);
  }
  return names;
}

function pieces(size: number) {
  const out: number[] = [];
  for (let left = size; left > 0; left -= out.at(-1)!) out.push(noteLengths.find((n) => n <= left)!);
  return out;
}

function barText(line: Note[], from: number, to: number, key: Key, chords: string[] | null) {
  const marks = new Map<string, number>();
  const ownSharps = (letter: string) => {
    const place = "FCGDAEB".indexOf(letter);
    return key.fifths > 0 ? Number(place < key.fifths) : -Number(6 - place < -key.fifths);
  };
  const symbol = (pitch: number) => {
    const { letter, sharps } = spell(mod12(pitch), key.fifths - 2);
    const octave = Math.round((pitch - sharps - naturals[letter]!) / 12) - 5;
    const mark = (marks.get(letter) ?? ownSharps(letter)) === sharps ? "" : ["__", "_", "=", "^", "^^"][sharps + 2];
    marks.set(letter, sharps);
    return mark + (octave > 0 ? letter.toLowerCase() + "'".repeat(octave - 1) : letter + ",".repeat(-octave));
  };
  const half = from + (to - from) / 2;
  const turns = chords && chords[0] !== chords[1] ? [half] : [];
  let out = "";
  const write = (start: number, end: number, pitch: number | null, goesOn: boolean) => {
    const cuts = [start, ...turns.filter((t) => t > start && t < end), end];
    cuts.slice(0, -1).forEach((at, i) => {
      const chord = at === from ? chords?.[0] : turns.includes(at) ? chords?.[1] : "";
      const text = pitch === null ? "z" : symbol(pitch);
      const sizes = pieces(cuts[i + 1]! - at);
      const more = i < cuts.length - 2 || goesOn;
      out += (chord ? `"${chord}"` : "") + sizes.map((n, k) => text + (n > 1 ? n : "") + (pitch !== null && (k < sizes.length - 1 || more) ? "-" : "")).join("");
    });
  };
  let at = from;
  for (const note of line) {
    if (note.end <= from || note.at >= to) continue;
    const start = Math.max(from, note.at);
    if (start > at) write(at, start, null, false);
    write(start, Math.min(to, note.end), note.pitch, note.end > to);
    at = Math.min(to, note.end);
  }
  if (at < to) write(at, to, null, false);
  return /^(z\d*)+$/.test(out) ? "Z" : out;
}

const joinBars = (bars: string[]) => `${bars.join("|")}|`.replace(/Z\|(?:Z\|)+/g, (rests) => `Z${rests.length / 2}|`);

export function noteScore(doc: StudioDoc, kind: ProjectPart["kind"], id: string): NoteScore | undefined {
  const parts = partsOf(doc, kind, id);
  if (parts.length === 0 || !parts.every(onlyNotes)) return undefined;
  const regions = parts.flatMap((p) => p.regions);
  const origin = kind === "mix" ? 0 : barBefore(doc, Math.min(...regions.map((r) => r.start)));
  let fold = 1;
  while (doc.bpm * fold > bpmLimits.max) fold /= 2;
  while (doc.bpm * fold < bpmLimits.min) fold *= 2;
  const played = parts.map(({ track, regions: own }) => own.flatMap((r) => regionEvents(track, r, doc.beatsPerBar, r.start, regionEnd(r)))).filter((events) => events.length > 0);
  if (played.length === 0) return undefined;
  const inScore = (beat: number) => (beat - origin) * fold;
  const events = played.flat();
  const steps = stepsFor(events.map((e) => inScore(e.beat)), events.map((e) => inScore(e.beat + e.length)));
  const tracks = leadFirst(
    played.map((events) =>
      events.map((e): Note => {
        const at = Math.round(inScore(e.beat) * steps);
        return { at, end: Math.max(at + 1, Math.round(inScore(e.beat + e.length) * steps)), pitch: e.pitch };
      }),
    ),
  );
  const all = tracks.flat();
  const beats = shorterBars[doc.beatsPerBar] ?? doc.beatsPerBar;
  const barSize = beats * steps;
  const bars = Math.max(1, Math.ceil(Math.max(...all.map((n) => n.end), inScore(Math.max(...regions.map(regionEnd))) * steps - 1) / barSize));
  const key = keyOf(doc, all);
  const [lead = [], second = []] = tracks.map((notes) => topLine(notes, holdsOn(notes)));
  const chords = tracks.length > 1 || holdsOn(all) ? chordsOf(all, bars, barSize, key) : [];
  const write = (section: string, vocal: Note[], ins: Note[], spare: Note[]) => {
    const head = ["X:1", "T:", `M:${beats}/4`, `L:1/${steps * 4}`, `Q:1/4=${Math.round(doc.bpm * fold)}`, 'V: Vocal clef=treble name="Vocal Melody" snm="Vocal"', 'V: Ins clef=treble name="Ins Melody" snm="Inst."', `K:${keyName(key)}`];
    const opens = Math.floor((vocal[0]?.at ?? 0) / barSize);
    for (let first = 0, next = 0; first < bars; first = next) {
      if (first === 0 && opens > 0) head.push("% intro");
      if (first === opens) head.push(`% ${section}`);
      next = Math.min(first + barsPerLine, first < opens ? opens : bars, bars);
      const row = Array.from({ length: next - first }, (_, i) => first + i);
      const text = (line: Note[], bar: number, named: boolean) => barText(line, bar * barSize, (bar + 1) * barSize, key, named ? chords.slice(bar * 2, bar * 2 + 2) : null);
      head.push("V: Vocal", joinBars(row.map((bar) => text(vocal, bar, true))));
      head.push("V: Ins", joinBars(row.map((bar) => (text(ins, bar, false) === "Z" ? text(spare, bar, false) : text(ins, bar, false)))));
    }
    return `${head.join("\n")}\n`;
  };
  const score = { sung: flashVocalRegister(write("verse", lead, second, [])).abc, played: write("interlude", [], lead, second) };
  return score.sung.length > yue2AbcMax || score.played.length > yue2AbcMax ? undefined : score;
}
