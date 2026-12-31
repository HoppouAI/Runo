import { z } from "zod";
import { connectorTool, museGrand, type StudioDoc, type StudioHeardVoice, type StudioHost, type StudioRegion, type StudioSungNote } from "@runo/shared";
import { endOf, placeOf } from "../engine/voice-time";
import { clamp, newRegion, noteName, secondsPerBeat, uid } from "../model";
import { asSung, boundsOf, centerOf, corrected, exact, inRegion, joinSung, midiNotes, moveAll, moveRoom, shiftNotes, sizeNote, sizeRoom, splitSung, sungTimeOf, timed, timeRoom, type SungTime } from "../sung-math";
import { gatherSounds, makeTrack } from "./build";
import { beatField, clipField, fail, findClip, keyText, notesText, pitchOf, projectField, round, withClips } from "./spec";
import { gridField } from "./notes";
import { placeTracks } from "./tracks";
import { applied } from "./view";

const VocalEdit = z.strictObject({
  action: z.enum(["correct_pitch", "correct_timing", "move_pitch", "set_pitch", "move_time", "resize", "shape", "mute", "unmute", "split", "join", "double", "delete_copies", "reset"]).describe(
    "correct_pitch: pull notes to the project key (strength, steady). correct_timing: pull starts to a grid (grid, strength). move_pitch: by semitones. set_pitch: to a note. move_time: by beats. resize: move one side of a note by beats (side, by). shape: set drift, vibrato, formant or gain_db. split: one note at a beat. join: chosen notes that touch. double: sing the chosen notes a second time on top, moved by semitones, for harmonies. delete_copies: take doubles away. reset: back to how it was sung",
  ),
  ids: z.array(z.string().max(64)).max(5000).optional().describe("Only these notes, ids from studio_read_notes. Without a choice the edit is for every sung note in the clip"),
  from: beatField("Only notes that start from this beat in the clip").optional(),
  until: beatField("Only notes that start before this beat in the clip").optional(),
  strength: z.number().min(0).max(1).optional().describe("1 is all the way"),
  steady: z.number().min(0).max(1).optional().describe("correct_pitch: how much to flatten slides inside notes, 0 keeps them"),
  grid: gridField.optional(),
  by: z.number().min(-1000).max(1000).optional().describe("Semitones for pitch, beats for time"),
  pitch: z.string().max(4).optional().describe("set_pitch: like A4"),
  side: z.enum(["start", "end"]).optional(),
  at: beatField("split: beat in the clip").optional(),
  drift: z.number().min(0).max(2).optional().describe("Slow pitch slides, 1 is as sung, 0 is flat"),
  vibrato: z.number().min(0).max(3).optional().describe("1 is as sung"),
  formant: z.number().min(-12).max(12).optional().describe("Voice size in semitones, up is smaller"),
  gain_db: z.number().min(-60).max(24).optional(),
});
type VocalEdit = z.infer<typeof VocalEdit>;

type Ear = { heard: StudioHeardVoice; seconds: number };

function audioOnly(region: StudioRegion) {
  if (region.kind !== "audio" || !region.assetId) return fail(`"${region.name}" is not audio`);
  return region.assetId;
}

async function earFor(host: StudioHost, region: StudioRegion): Promise<Ear> {
  const id = audioOnly(region);
  const [heard, source] = await Promise.all([host.hearVoice(id), host.asset(id)]);
  return { heard, seconds: source.seconds };
}

const beatOf = (time: SungTime, n: StudioSungNote) => Math.min(time.beatOf(placeOf(n)), time.beatOf(endOf(n)));
const inside = (region: StudioRegion, notes: StudioSungNote[], time: SungTime) => notes.filter((n) => inRegion(region, n, time));

function vocalView(region: StudioRegion, { heard, seconds }: Ear, spb: number) {
  const time = sungTimeOf(region, spb, seconds);
  return inside(region, region.sung ?? heard.notes, time)
    .sort((a, b) => beatOf(time, a) - beatOf(time, b))
    .map((n) => {
      const pitch = n.pitch + n.shift + region.semitones;
      const near = clamp(Math.round(pitch), 0, 127);
      const [a, b] = [time.beatOf(placeOf(n)), time.beatOf(endOf(n))];
      const extras = [n.drift !== 1 && `drift ${round(n.drift, 2)}`, n.vibrato !== 1 && `vibrato ${round(n.vibrato, 2)}`, n.formant && `formant ${round(n.formant, 1)}`, n.gain && `gain ${round(n.gain, 1)}`, n.muted && "muted", n.lane && "copy"].filter(Boolean);
      const cents = Math.round((pitch - near) * 100);
      return `[${n.id}] ${noteName(near)}${cents ? `${cents > 0 ? "+" : ""}${cents}c` : ""} ${round(Math.min(a, b), 2)} ${round(Math.abs(b - a), 2)}${extras.length > 0 ? ` (${extras.join(", ")})` : ""}`;
    })
    .join("; ");
}

function editVocal(doc: StudioDoc, region: StudioRegion, e: VocalEdit, { heard, seconds }: Ear): StudioRegion {
  const spb = secondsPerBeat(doc.bpm);
  const time = sungTimeOf(region, spb, seconds);
  const notes = region.sung ?? heard.notes;
  const ids = e.ids && new Set(e.ids);
  const chosen = inside(region, notes, time).filter((n) => (!ids || ids.has(n.id)) && beatOf(time, n) >= (e.from ?? -Infinity) - 1e-6 && beatOf(time, n) < (e.until ?? Infinity));
  if (chosen.length === 0) return fail("No sung notes match that choice, look with studio_read_notes");
  const group = new Set(chosen.map((n) => n.id));
  const save = (sung: StudioSungNote[]): StudioRegion => ({ ...region, sung });
  const each = (change: (n: StudioSungNote) => StudioSungNote) => save(notes.map((n) => (group.has(n.id) ? change(n) : n)));
  const bounds = boundsOf(region, time, seconds);
  const center = centerOf({ step: heard.step, notes: Float32Array.from(heard.pitches) });
  const only = () => (chosen.length === 1 ? (chosen[0] as StudioSungNote) : fail(`${e.action} works on one note, give its id`));
  const need = (value: number | undefined, what: string) => value ?? fail(`${e.action} needs ${what}`);
  const inSeconds = (beats: number) => time.secondsOf(beats) - time.secondsOf(0);
  switch (e.action) {
    case "correct_pitch":
      return each((n) => corrected(n, doc, region.semitones, e.strength ?? 1, e.steady ?? 0));
    case "correct_timing":
      return save(timed(region, notes, group, time, bounds, e.grid ?? "1/16", e.strength ?? 1));
    case "move_pitch": {
      const by = need(e.by, "by");
      const [down, up] = moveRoom(chosen, region.semitones);
      return by < down || by > up ? fail(`Those notes can move from ${round(down, 1)} to ${round(up, 1)} semitones`) : save(moveAll(notes, group, by));
    }
    case "set_pitch": {
      const wanted = pitchOf(e.pitch ?? fail("set_pitch needs a pitch like A4"));
      return each((n) => ({ ...n, shift: exact(clamp(wanted - n.pitch - region.semitones, -24, 24)) }));
    }
    case "move_time":
      return save(shiftNotes(notes, group, clamp(inSeconds(need(e.by, "by")), ...timeRoom(notes, group, bounds))));
    case "resize": {
      const [note, side] = [only(), e.side ?? "end"];
      const own = region.reversed ? (side === "end" ? "start" : "end") : side;
      return save(sizeNote(notes, note.id, own, clamp(inSeconds(need(e.by, "by")), ...sizeRoom(notes, note.id, own, bounds))));
    }
    case "shape":
      return each((n) => ({ ...n, drift: e.drift ?? n.drift, vibrato: e.vibrato ?? n.vibrato, formant: e.formant ?? n.formant, gain: e.gain_db ?? n.gain }));
    case "mute":
    case "unmute":
      return each((n) => ({ ...n, muted: e.action === "mute" }));
    case "split":
      return save(splitSung(notes, only().id, time.secondsOf(need(e.at, "at")), uid(), center) ?? fail("That beat is outside the note or too close to its edge"));
    case "join":
      return save(joinSung(notes, group, center));
    case "double": {
      const lane = uid();
      const by = e.by ?? 0;
      return save([...notes, ...chosen.map((n) => ({ ...n, id: uid(), lane, shift: exact(clamp(n.shift + by, -24, 24)), gain: e.gain_db ?? n.gain, formant: e.formant ?? n.formant, muted: false }))]);
    }
    case "delete_copies":
      return save(notes.filter((n) => !n.lane || !group.has(n.id)));
    case "reset":
      return save(asSung(notes, group));
  }
}

export const vocalTools = [
  connectorTool({
    name: "studio_read_notes",
    title: "Read the notes in a clip",
    description:
      'The notes in a clip with their ids, for exact edits. Written as "[id] pitch start length velocity" for instrument clips. For audio with one voice or instrument it listens and gives the sung notes as "[id] pitch start length", with how many cents they are off, like A4-23c. Beats are from the start of the clip. Listening to a clip the first time can take a little while.',
    input: { project: projectField, clip: clipField },
    read: true,
    run: (a, host: StudioHost) => {
      const { doc } = host.project(a.project);
      const { region } = findClip(doc, a.clip);
      const about = { id: region.id, name: region.name, start: round(region.start), length: round(region.length) };
      if (region.kind === "midi") return { ...about, notes: notesText(region.notes, region.offset, true) };
      if (region.kind === "pattern") return fail(`"${region.name}" plays drum pattern ${region.pattern}, use studio_get with full detail`);
      return host.settle(`Listening to ${region.name}`, async (inner) => {
        const ear = await earFor(inner, region);
        const view = vocalView(region, ear, secondsPerBeat(doc.bpm));
        return view ? { ...about, ...(ear.heard.key ? { sounds_like_key: keyText(ear.heard.key) } : {}), sung_notes: view } : { ...about, note: "No sung notes were heard. This works on a single voice or instrument, so split a full song into stems first" };
      });
    },
  }),
  connectorTool({
    name: "studio_edit_vocals",
    title: "Edit sung notes",
    description:
      "Change single notes inside a vocal or solo recording: pitch, timing, length, slides, vibrato, voice size and level, or add harmonies by doubling notes. For always on tuning of a whole track use pitch_correction in studio_edit_tracks instead. Works on one voice at a time.",
    input: { project: projectField, clip: clipField, edits: z.array(VocalEdit).min(1).max(200) },
    run: (a, host: StudioHost) => {
      const { region } = findClip(host.project(a.project).doc, a.clip);
      audioOnly(region);
      return host.settle(`Editing ${region.name}`, async (inner) => {
        const ear = await earFor(inner, region);
        applied(inner, a.project, `Sung notes in ${region.name}`, (doc) =>
          a.edits.reduce((now, e) => withClips(now, [region.id], (r) => (r.assetId === region.assetId ? editVocal(now, r, e, ear) : fail("That clip was changed while listening, try again"))), doc),
        );
        const { doc } = inner.project(a.project);
        return { done: true, page: inner.page(a.project), clip: region.id, sung_notes: vocalView(findClip(doc, region.id).region, ear, secondsPerBeat(doc.bpm)) };
      });
    },
  }),
  connectorTool({
    name: "studio_vocals_to_notes",
    title: "Turn a vocal into notes",
    description: "Listen to a vocal or solo clip and put its melody as notes on a new instrument track right below. Good for doubling a melody or finding out what is sung.",
    input: { project: projectField, clip: clipField, instrument: z.string().max(60).default(museGrand).describe("Instrument id from studio_catalog"), name: z.string().min(1).max(200).optional() },
    run: (a, host: StudioHost) => {
      const { region } = findClip(host.project(a.project).doc, a.clip);
      audioOnly(region);
      return host.settle(`Listening to ${region.name}`, async (inner) => {
        const { heard, seconds } = await earFor(inner, region);
        const sounds = await gatherSounds(inner, []);
        return applied(inner, a.project, `Notes from ${region.name}`, (doc) => {
          const { region: now, track } = findClip(doc, region.id);
          const time = sungTimeOf(now, secondsPerBeat(doc.bpm), seconds);
          const notes = midiNotes(now, inside(now, now.sung ?? heard.notes, time), time, (n) => heard.loud[n.id] ?? 0.1);
          if (notes.length === 0) return fail("No sung notes were heard in that clip");
          const name = (a.name ?? `${now.name} Notes`).slice(0, 200);
          const made = makeTrack(doc, { type: "instrument", name, instrument: a.instrument }, sounds);
          return placeTracks(doc, [{ ...made, regions: [newRegion({ kind: "midi", name, start: now.start, length: now.length, loop: now.loop, notes })] }], doc.tracks.indexOf(track) + 2);
        });
      });
    },
  }),
];
