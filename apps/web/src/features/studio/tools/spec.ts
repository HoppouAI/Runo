import { z } from "zod";
import { ConnectorError, idField, studioNoteNames, studioPatternNames, type StudioDoc, type StudioNote, type StudioRegion, type StudioScale, type StudioTrack } from "@runo/shared";
import { drumRows, type DrumKey } from "../engine/drums";
import { stepsPerBeat } from "../engine/schedule";
import { newNote, noteName } from "../model";

export const fail = (message: string): never => {
  throw new ConnectorError(message);
};

export const round = (x: number, places = 3) => Math.round(x * 10 ** places) / 10 ** places;
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
export const alike = (a: string, b: string) => plain(a) === plain(b);

export const projectField = idField("Project id from studio_list_projects");
export const trackField = z.string().min(1).max(200).describe("Track id, name or number (1 is the top track)");
export const clipField = z.string().min(1).max(200).describe("Clip id or name");
export const beatField = (what: string) => z.number().min(0).max(100_000).describe(what);
export const noteText = z
  .string()
  .max(400_000)
  .describe('Notes as "pitch start length velocity", split by ;  Start and length are in beats from the start of the clip, velocity is 0 to 1 and can be left out. Join pitches with + for chords. Example: "C4 0 1 0.8; E4+G4 1 0.5; Bb3 1.5 2.5"');

const letters: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

function pitchClass(text: string) {
  const m = /^([a-g])([#♯b♭]?)$/i.exec(text.trim());
  if (!m) return null;
  const bend = !m[2] ? 0 : "#♯".includes(m[2]) ? 1 : -1;
  return ((letters[(m[1] as string).toLowerCase()] as number) + bend + 12) % 12;
}

export function pitchOf(text: string) {
  const number = /^\d+$/.test(text) ? Number(text) : null;
  const m = /^([a-g][#♯b♭]?)(-?\d)$/i.exec(text);
  const name = m && (letters[(m[1] as string)[0]?.toLowerCase() ?? ""] as number) + ((m[1] as string)[1] ? ("#♯".includes((m[1] as string)[1] as string) ? 1 : -1) : 0) + (Number(m[2]) + 1) * 12;
  const pitch = number ?? name;
  return pitch !== null && pitch >= 0 && pitch <= 127 ? pitch : fail(`"${text}" is not a note, write it like C4 or F#3 (C4 is middle C)`);
}

export const keyField = z.string().max(40).describe('Like "A minor", "F# major", "D minor pentatonic", or "none"');

export function keyOfText(text: string): Pick<StudioDoc, "key" | "scale"> {
  if (/^\s*(none|no key|off)\s*$/i.test(text)) return { key: null, scale: "major" };
  const m = /^\s*([a-g][#♯b♭]?)\s*(.*?)\s*$/i.exec(text);
  const key = m && pitchClass(m[1] as string);
  const names: Record<string, StudioScale> = { "": "major", major: "major", maj: "major", minor: "minor", min: "minor", m: "minor", chromatic: "chromatic", majorpentatonic: "majorPentatonic", minorpentatonic: "minorPentatonic", pentatonic: "majorPentatonic" };
  const scale = names[plain(m?.[2] ?? "")];
  return typeof key === "number" && scale ? { key, scale } : fail(`"${text}" is not a key, write it like "A minor"`);
}

const scaleWords: Record<StudioScale, string> = { chromatic: "chromatic", major: "major", minor: "minor", majorPentatonic: "major pentatonic", minorPentatonic: "minor pentatonic" };
export const keyText = ({ key, scale }: { key: number | null; scale: StudioScale }) => (key === null ? "none" : `${studioNoteNames[key]} ${scaleWords[scale]}`);

export function parseNotes(text: string, offset = 0): StudioNote[] {
  const parts = text.split(/[;\n]+/).map((p) => p.trim()).filter(Boolean);
  return parts.flatMap((part) => {
    const [pitches = "", start = "", length = "", velocity = "0.8"] = part.split(/[\s,]+/);
    const [from, long, loud] = [Number(start), Number(length), Number(velocity)];
    if (!start || !length || !(from >= 0) || !(long >= 0.01) || !(loud >= 0 && loud <= 127)) return fail(`"${part}" is not a note, write "pitch start length velocity" like "C4 0 1 0.8"`);
    return pitches.split("+").map((p) => newNote(pitchOf(p), from + offset, long, loud > 1 ? loud / 127 : loud));
  });
}

export function notesText(notes: StudioNote[], offset: number, ids: boolean) {
  const groups = new Map<string, StudioNote[]>();
  for (const n of [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch)) {
    const key = ids ? n.id : `${round(n.start)} ${round(n.length)} ${round(n.velocity, 2)}`;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  return [...groups.values()].map((group) => {
    const n = group[0] as StudioNote;
    return `${ids ? `[${n.id}] ` : ""}${group.map((g) => noteName(g.pitch)).join("+")} ${round(n.start - offset)} ${round(n.length)} ${round(n.velocity, 2)}`;
  }).join("; ");
}

const line = z.string().max(400).optional();
export const stepFields = { kick: line, snare: line, clap: line, hat: line, open: line, tom: line, perc: line, crash: line };
export const stepHelp = "Each drum line is 16 steps per 4/4 bar: X loud, x normal, o soft, . silent. Short lines repeat to fill the pattern. hat is the closed hat, open is the open hat.";
export type StepLines = Partial<Record<DrumKey, string | undefined>>;
const levels: Record<string, number> = { X: 1, x: 0.8, o: 0.45, ".": 0, "-": 0 };

export function parseSteps(lines: StepLines, count: number) {
  const out: Record<string, number[]> = {};
  for (const { key } of drumRows) {
    const text = lines[key]?.replace(/[\s|]/g, "");
    if (text === undefined) continue;
    const marks = [...text];
    if (marks.some((c) => levels[c] === undefined)) fail(`The ${key} line has a mark that is not X, x, o or .`);
    if (marks.length > count) fail(`The ${key} line has ${marks.length} steps, this pattern has ${count}`);
    const repeats = marks.length > 0 && count % marks.length === 0;
    out[key] = Array.from({ length: count }, (_, i) => levels[(repeats ? marks[i % marks.length] : marks[i]) ?? "."] ?? 0);
  }
  return out;
}

export const stepsText = (steps: number[], perBar: number) =>
  steps
    .map((v) => (v <= 0 ? "." : v < 0.62 ? "o" : v < 0.9 ? "x" : "X"))
    .join("")
    .replace(new RegExp(`(.{${perBar}})(?=.)`, "g"), "$1|");

export const patternName = z.enum(studioPatternNames);
export const stepCount = (doc: Pick<StudioDoc, "beatsPerBar">, bars: number) => bars * doc.beatsPerBar * stepsPerBeat;

function one<T extends { id: string; name: string }>(list: T[], ref: string, what: string, where: string): T {
  const byId = list.find((x) => x.id === ref);
  if (byId) return byId;
  const named = list.filter((x) => x.name.trim().toLowerCase() === ref.trim().toLowerCase());
  if (named.length > 1) return fail(`${named.length} ${what}s are called "${ref}", use an id: ${named.map((x) => x.id).join(", ")}`);
  return named[0] ?? fail(`There is no ${what} "${ref}"${where}`);
}

export function findTrack(doc: StudioDoc, ref: string): StudioTrack {
  const byNumber = /^\d{1,3}$/.test(ref) && !doc.tracks.some((t) => t.name === ref) ? doc.tracks[Number(ref) - 1] : undefined;
  return byNumber ?? one(doc.tracks, ref, "track", doc.tracks.length > 0 ? `. The tracks are: ${doc.tracks.map((t) => t.name).join(", ").slice(0, 600)}` : ", the project has no tracks yet");
}

export function findClip(doc: StudioDoc, ref: string): { track: StudioTrack; region: StudioRegion } {
  const region = one(doc.tracks.flatMap((t) => t.regions), ref, "clip", ", look at studio_get for the clips");
  return { region, track: doc.tracks.find((t) => t.regions.includes(region)) as StudioTrack };
}

export function clipsFor(doc: StudioDoc, refs: string[] | undefined, track: string | undefined) {
  if (refs?.length) return refs.map((r) => findClip(doc, r).region.id);
  if (track) return findTrack(doc, track).regions.map((r) => r.id);
  return fail("Say which clips, by clip ids or a whole track");
}

export const withTrack = (doc: StudioDoc, id: string, change: (t: StudioTrack) => StudioTrack): StudioDoc => ({ ...doc, tracks: doc.tracks.map((t) => (t.id === id ? change(t) : t)) });

export function withClips(doc: StudioDoc, ids: string[], change: (r: StudioRegion, t: StudioTrack) => StudioRegion | StudioRegion[]): StudioDoc {
  const picked = new Set(ids);
  return { ...doc, tracks: doc.tracks.map((t) => (t.regions.some((r) => picked.has(r.id)) ? { ...t, regions: t.regions.flatMap((r) => (picked.has(r.id) ? change(r, t) : r)) } : t)) };
}
