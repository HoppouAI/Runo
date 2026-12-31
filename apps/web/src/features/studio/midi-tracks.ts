import { maxFolderDepth, museDrums, museGrand, museSound, type HeardTrack, type StudioDoc, type StudioNote, type StudioRegion, type StudioTrack } from "@runo/shared";
import { instrumentById } from "./engine/instruments";
import { foldersAbove, maxFolders, newFolder } from "./groups";
import { clamp, newRegion, newTrack, uid } from "./model";
import { maxTracks } from "./split-doc";
import { sungTimeOf } from "./sung-math";

export type MidiKind = "voice" | "notes" | "drums" | "mix";
export type HeardPart = { name: string; program: number; drums: boolean; notes: Map<string, StudioNote[]> };

const mixVolume = -6;

const byWord: [RegExp, string][] = [
  [/808/i, "808"],
  [/synth.?bass/i, museSound(38)],
  [/bass/i, museSound(33)],
  [/acoustic.?g|nylon|steel/i, museSound(25)],
  [/guitar|\bgtr\b/i, museSound(27)],
  [/e.?piano|rhodes|electric piano/i, museSound(4)],
  [/organ/i, museSound(16)],
  [/violin/i, museSound(40)],
  [/cello/i, museSound(42)],
  [/string/i, museSound(48)],
  [/trumpet/i, museSound(56)],
  [/sax/i, museSound(65)],
  [/brass|horn/i, museSound(61)],
  [/flute|wind/i, museSound(73)],
  [/bell/i, museSound(9)],
  [/pad\b/i, museSound(89)],
  [/lead|synth/i, museSound(81)],
];

const drumWords = /drum|\bbeat\b|percussion|snare|kick|\bhats?\b|cymbal/i;
const voiceWords = /vocal|voice|\bvox\b|acapella|a cappella|sing|\brap\b|choir|harmon|ad.?lib/i;
const mixWords = /instrumental|\bmix\b|master|\bsong\b|\bfull\b/i;

export function guessKind(name: string, fromSong: boolean): MidiKind {
  if (drumWords.test(name)) return "drums";
  if (voiceWords.test(name)) return "voice";
  if (mixWords.test(name)) return "mix";
  return byWord.some(([words]) => words.test(name)) || !fromSong ? "notes" : "mix";
}

const titled = (name: string) => name.replaceAll("_", " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
const outOfTheBass = (instrument: string) => (instrumentById(instrument).category === "Bass" ? -(instrumentById(instrument).patch?.transpose ?? 0) : 0);

function soundFor(part: HeardPart, kind: MidiKind, trackName: string) {
  if (part.drums) return museDrums;
  if (kind === "mix") return museSound(clamp(part.program, 0, 127));
  if (kind === "voice") return museGrand;
  return byWord.find(([words]) => words.test(trackName))?.[1] ?? museGrand;
}

export function notesInClip(region: StudioRegion, { drums, notes }: HeardTrack, spb: number, seconds: number): StudioNote[] {
  const time = sungTimeOf(region, spb, seconds);
  const span = region.loop || region.length;
  const shift = drums ? 0 : Math.round(region.semitones);
  return notes.flatMap(([on, off, pitch, velocity]): StudioNote[] => {
    const [a, b] = [time.beatOf(on), time.beatOf(off)].sort((x, y) => x - y) as [number, number];
    if (b <= 0.01 || a >= span - 0.01 || (drums && a < -0.02)) return [];
    const start = Math.max(0, a);
    return [{ id: uid(), pitch: clamp(pitch + shift, 0, 127), start, length: Math.max(0.02, Math.min(span, b) - start), velocity: clamp(velocity / 127, 0.05, 1) }];
  });
}

export function partsFrom(regions: StudioRegion[], heard: Map<string, HeardTrack[]>, spb: number, secondsOf: (assetId: string) => number): HeardPart[] {
  const parts = new Map<string, HeardPart>();
  for (const region of regions) {
    const id = region.assetId ?? "";
    for (const track of heard.get(id) ?? []) {
      const notes = notesInClip(region, track, spb, secondsOf(id));
      if (notes.length === 0) continue;
      const part = parts.get(track.name) ?? { name: track.name, program: track.program, drums: track.drums, notes: new Map() };
      part.notes.set(region.id, notes);
      parts.set(track.name, part);
    }
  }
  return [...parts.values()];
}

export function withMidi(doc: StudioDoc, sourceId: string, parts: HeardPart[], { kind, mute }: { kind: MidiKind; mute: boolean }) {
  const at = doc.tracks.findIndex((t) => t.id === sourceId);
  const source = doc.tracks[at];
  const nothing = { doc, made: [] as StudioTrack[] };
  if (!source) return nothing;
  const name = `${source.name.slice(0, 190)} MIDI`;
  const folder = parts.length > 1 && doc.groups.length < maxFolders && foldersAbove(doc, source.groupId).length < maxFolderDepth ? uid() : "";
  const before = folder ? newFolder(doc, { id: folder, name, parentId: source.groupId }) : doc;
  const tracks = [...before.tracks];
  const made: StudioTrack[] = [];
  for (const part of parts.slice(0, maxTracks - tracks.length)) {
    const label = parts.length > 1 ? titled(part.name) : name;
    const instrument = soundFor(part, kind, source.name);
    const up = part.drums ? 0 : outOfTheBass(instrument);
    const regions = source.regions.flatMap((r) => {
      const notes = part.notes.get(r.id);
      return notes ? [newRegion({ kind: "midi", name: label, start: r.start, length: r.length, loop: r.loop, notes: notes.slice(0, 20_000).map((n) => (up ? { ...n, pitch: clamp(n.pitch + up, 0, 127) } : n)) })] : [];
    });
    if (regions.length === 0) continue;
    const track = newTrack({ ...before, tracks }, "instrument", { name: label, instrument, regions, groupId: folder || source.groupId, volume: parts.length > 1 ? mixVolume : 0 });
    tracks.splice(at + 1 + made.length, 0, track);
    made.push(track);
  }
  if (made.length === 0) return nothing;
  return { doc: { ...before, tracks: mute ? tracks.map((t) => (t.id === sourceId ? { ...t, mute: true, solo: false } : t)) : tracks }, made };
}
