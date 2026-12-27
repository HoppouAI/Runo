import { z } from "zod";
import { connectorTool, StudioPad, type StudioDoc, type StudioHost, type StudioNote, type StudioRegion } from "@runo/shared";
import { beatStarters } from "../engine/drums";
import { clamp, gridBeats, gridSizes, scaleNotes, snapTo, type GridSize } from "../model";
import { gatherSounds, PadSpec, patternOf, PatternSpec, withPads } from "./build";
import { alike, beatField, clipField, fail, findClip, findTrack, noteText, notesText, parseNotes, patternName, pitchOf, projectField, trackField, withClips, withTrack } from "./spec";
import { applied } from "./view";

export const gridField = z.enum(gridSizes.filter((g) => g !== "smart" && g !== "bar") as [GridSize, ...GridSize[]]).describe("Note size, T is triplets");
const pitchField = z.string().max(4);

const NoteEdit = z.strictObject({
  action: z.enum(["add", "replace_all", "delete", "set", "move", "transpose", "scale_up", "velocity", "quantize", "humanize", "legato", "fit_key"]).describe(
    "add: the notes in notes. replace_all: swap every note for notes. set: give the chosen notes a pitch, start, length or velocity. move: by beats. transpose: by semitones. scale_up: by scale steps in the project key (negative goes down). velocity: multiply by amount. quantize: starts to the grid. humanize: small random changes in time and velocity. legato: stretch each note to the next one. fit_key: move notes outside the key to the nearest one inside",
  ),
  notes: noteText.optional(),
  ids: z.array(z.string().max(64)).max(5000).optional().describe("Only these notes, ids from studio_read_notes. Without a choice the edit is for every note in the clip"),
  from: beatField("Only notes from this beat in the clip").optional(),
  until: beatField("Only notes before this beat in the clip").optional(),
  low: pitchField.optional().describe("Only notes from this pitch up, like C3"),
  high: pitchField.optional().describe("Only notes up to this pitch"),
  by: z.number().min(-100_000).max(100_000).optional().describe("move: beats. transpose: semitones. scale_up: steps"),
  amount: z.number().min(0).max(4).optional().describe("velocity: 1 is unchanged. quantize: strength 0 to 1. humanize: 0 to 1, 0.3 is subtle"),
  grid: gridField.optional(),
  lengths: z.boolean().optional().describe("quantize: also snap the lengths"),
  pitch: pitchField.optional(),
  start: beatField("set: beat in the clip").optional(),
  length: z.number().min(0.01).max(100_000).optional(),
  velocity: z.number().min(0).max(1).optional(),
});
type NoteEdit = z.infer<typeof NoteEdit>;

function steps(pitch: number, by: number, allowed: Set<number>) {
  let now = pitch;
  for (let left = Math.abs(Math.round(by)); left > 0; ) {
    now += Math.sign(by);
    if (now < 0 || now > 127) return pitch;
    if (allowed.has(now % 12)) left--;
  }
  return now;
}

function nearest(pitch: number, allowed: Set<number>) {
  for (let away = 0; away < 12; away++) for (const p of [pitch - away, pitch + away]) if (p >= 0 && p <= 127 && allowed.has(p % 12)) return p;
  return pitch;
}

function editNotes(doc: StudioDoc, region: StudioRegion, e: NoteEdit): StudioRegion {
  const { offset, notes } = region;
  if (e.action === "add" || e.action === "replace_all") {
    const fresh = parseNotes(e.notes ?? fail("Say the notes to add"), offset);
    const long = Math.max(0, ...fresh.map((n) => n.start + n.length)) - offset;
    const bars = Math.ceil(long / doc.beatsPerBar - 1e-6) * doc.beatsPerBar;
    return { ...region, notes: e.action === "add" ? [...notes, ...fresh] : fresh, length: region.loop ? region.length : Math.max(region.length, bars) };
  }
  const [low, high] = [e.low ? pitchOf(e.low) : 0, e.high ? pitchOf(e.high) : 127];
  const ids = e.ids && new Set(e.ids);
  const chosen = (n: StudioNote) => (!ids || ids.has(n.id)) && n.start - offset >= (e.from ?? -Infinity) - 1e-6 && n.start - offset < (e.until ?? Infinity) && n.pitch >= low && n.pitch <= high;
  if (ids && !notes.some(chosen)) return fail("None of those notes are in the clip, read them again with studio_read_notes");
  if (e.action === "delete") return { ...region, notes: notes.filter((n) => !chosen(n)) };
  const by = e.by ?? 0;
  const allowed = scaleNotes(doc.key ?? 0, doc.key === null ? "chromatic" : doc.scale);
  if ((e.action === "scale_up" || e.action === "fit_key") && doc.key === null) return fail("The project has no key yet, set one with studio_project_settings");
  const each: Record<Exclude<NoteEdit["action"], "add" | "replace_all" | "delete">, (n: StudioNote) => StudioNote> = {
    set: (n) => ({ ...n, pitch: e.pitch ? pitchOf(e.pitch) : n.pitch, start: e.start === undefined ? n.start : e.start + offset, length: e.length ?? n.length, velocity: e.velocity ?? n.velocity }),
    move: (n) => ({ ...n, start: Math.max(0, n.start + by) }),
    transpose: (n) => ({ ...n, pitch: clamp(Math.round(n.pitch + by), 0, 127) }),
    scale_up: (n) => ({ ...n, pitch: steps(n.pitch, by, allowed) }),
    velocity: (n) => ({ ...n, velocity: clamp(e.velocity ?? n.velocity * (e.amount ?? 1), 0.02, 1) }),
    quantize: (n) => {
      const grid = gridBeats(e.grid ?? "1/16", 4, 40);
      const start = n.start - offset;
      return { ...n, start: Math.max(0, offset + start + (snapTo(start, grid) - start) * Math.min(1, e.amount ?? 1)), length: e.lengths ? Math.max(grid, snapTo(n.length, grid)) : n.length };
    },
    humanize: (n) => {
      const much = Math.min(1, e.amount ?? 0.3);
      return { ...n, start: Math.max(offset, n.start + (Math.random() - 0.5) * 0.12 * much), velocity: clamp(n.velocity + (Math.random() - 0.5) * 0.5 * much, 0.1, 1) };
    },
    legato: (n) => {
      const next = Math.min(...notes.filter((o) => o.start > n.start + 0.01).map((o) => o.start));
      return Number.isFinite(next) ? { ...n, length: Math.max(0.05, next - n.start) } : n;
    },
    fit_key: (n) => ({ ...n, pitch: nearest(n.pitch, allowed) }),
  };
  const change = each[e.action];
  return { ...region, notes: notes.map((n) => (chosen(n) ? change(n) : n)) };
}

const notesOnly = (region: StudioRegion) => (region.kind === "midi" ? region : fail(region.kind === "audio" ? `"${region.name}" is audio, use studio_edit_vocals for sung notes` : `"${region.name}" plays a drum pattern, use studio_edit_drums`));

export const noteTools = [
  connectorTool({
    name: "studio_edit_notes",
    title: "Edit notes",
    description: "Write and change the notes in a clip on an instrument, sampler or drum track. Beats are from the start of the clip. Edits run in order and go in together.",
    input: { project: projectField, clip: clipField, edits: z.array(NoteEdit).min(1).max(200) },
    run: (a, host: StudioHost) => {
      const { region } = findClip(host.project(a.project).doc, a.clip);
      const result = applied(host, a.project, `Notes in ${region.name}`, (doc) => a.edits.reduce((now, e) => withClips(now, [region.id], (r) => editNotes(now, notesOnly(r), e)), doc));
      const after = findClip(host.project(a.project).doc, region.id).region;
      return { ...result, clip: { id: after.id, name: after.name, notes: notesText(after.notes, after.offset, false).slice(0, 6000) } };
    },
  }),
  connectorTool({
    name: "studio_edit_drums",
    title: "Edit drum patterns",
    description: "Write the step patterns A to H of a drum track, or load a ready made beat. Only the lines you give change. The patterns play where clips are placed, use studio_add_clips to place them.",
    input: {
      project: projectField,
      track: trackField,
      beat: z.string().max(60).optional().describe("Ready made beat from studio_catalog, fills patterns A and B and picks its kit"),
      patterns: z.array(PatternSpec.partial({ bars: true })).max(8).default([]),
      clear: z.array(patternName).max(8).optional().describe("Patterns to empty first"),
    },
    run: (a, host: StudioHost) =>
      applied(host, a.project, "Drum patterns", (doc) => {
        const track = findTrack(doc, a.track);
        if (track.type !== "drums") return fail(`"${track.name}" is not a drum track`);
        const beat = a.beat === undefined ? null : (beatStarters.find((b) => alike(b.name, a.beat ?? "")) ?? fail(`There is no beat "${a.beat}". There are: ${beatStarters.map((b) => b.name).join(", ")}`));
        const patterns = { ...track.patterns, ...(beat ? { A: beat.a, B: beat.b } : {}) };
        for (const name of a.clear ?? []) patterns[name] = { bars: patterns[name]?.bars ?? 1, steps: {} };
        for (const { name, bars, ...lines } of a.patterns) patterns[name] = patternOf(doc, bars ?? patterns[name]?.bars ?? 1, lines, patterns[name]);
        return withTrack(doc, track.id, (t) => ({ ...t, patterns, instrument: beat?.kit ?? t.instrument }));
      }),
  }),
  connectorTool({
    name: "studio_edit_pads",
    title: "Edit sampler pads",
    description: "Load songs or sounds on the 16 pads of a sampler track and set their start, end, gain and pitch. Notes play them: C2 is pad 1, C#2 is pad 2 and so on. In keys mode pad 1 is played across the keyboard.",
    input: { project: projectField, track: trackField, pads: z.array(PadSpec).max(16).default([]), clear: z.array(z.number().int().min(1).max(16)).max(16).optional() },
    run: async (a, host: StudioHost) => {
      const sounds = await gatherSounds(host, a.pads);
      return applied(host, a.project, "Sampler pads", (doc) =>
        withTrack(doc, findTrack(doc, a.track).id, (t) => {
          const gone = new Set(a.clear ?? []);
          return withPads({ ...t, pads: t.pads.map((p, i) => (gone.has(i + 1) ? StudioPad.parse({}) : p)) }, a.pads, sounds);
        }),
      );
    },
  }),
];
