import { z } from "zod";
import { connectorTool, type StudioDoc, type StudioEffect, type StudioHost, type StudioPoint, type StudioTrack, maxFolderDepth } from "@runo/shared";
import { copyTrack } from "../copy-track";
import { tuneKnobs, tuneLane } from "../engine/tune-knobs";
import { knobKey, powerKey, powerOver } from "../engine/automation";
import { cueKey, switchKey } from "../engine/cues";
import { effectDef } from "../engine/effects";
import { newFolder, place } from "../groups";
import { clamp, uid } from "../model";
import { maxTracks } from "../split-doc";
import { EffectSpec, effectParam, effectSettings, gatherSounds, makeEffect, makeTrack, mixFields, paramValue, soundsIn, TrackSpec, withMix, withoutEffectLanes } from "./build";
import { alike, beatField, fail, findTrack, projectField, trackField, withTrack } from "./spec";
import { applied } from "./view";

const maxEffects = 24;
const maxPoints = 5000;

export function placeTracks(doc: StudioDoc, added: StudioTrack[], at?: number): StudioDoc {
  if (doc.tracks.length + added.length > maxTracks) return fail(`A project can have ${maxTracks} tracks`);
  const tracks = [...doc.tracks];
  tracks.splice(at === undefined ? tracks.length : clamp(at - 1, 0, tracks.length), 0, ...added);
  return { ...doc, tracks };
}

function inGroup(doc: StudioDoc, trackId: string, name: string): StudioDoc {
  const into = (now: StudioDoc, parentId: string) => (now.tracks.find((t) => t.id === trackId)?.groupId === parentId ? now : place(now, trackId, { parentId }));
  const whole = name ? doc.groups.find((g) => alike(g.name, name)) : undefined;
  if (!name || whole) return into(doc, whole?.id ?? "");
  const parts = name.split("/").map((part) => part.trim()).filter(Boolean);
  if (parts.length > maxFolderDepth) return fail(`Folders can be ${maxFolderDepth} deep`);
  let parentId = "";
  return parts.reduce((now, part) => {
    const known = now.groups.find((g) => g.parentId === parentId && alike(g.name, part));
    const here = into(now, parentId);
    parentId = known?.id ?? uid();
    return known ? into(here, known.id) : newFolder(here, { id: parentId, name: part, around: trackId });
  }, doc);
}

function findEffect(track: StudioTrack, ref: string): StudioEffect {
  const byId = track.effects.find((e) => e.id === ref);
  if (byId) return byId;
  const same = track.effects.filter((e) => e.type === ref || alike(effectDef(e.type)?.name ?? "", ref));
  if (same.length > 1) return fail(`"${track.name}" has ${same.length} of that effect, use an id: ${same.map((e) => e.id).join(", ")}`);
  return same[0] ?? fail(`"${track.name}" has no effect "${ref}". It has: ${track.effects.map((e) => e.type).join(", ") || "none"}`);
}

const EffectEdit = z.strictObject({
  track: trackField,
  action: z.enum(["add", "change", "remove", "move", "clear", "all_on", "all_off"]).describe("clear takes every effect off the track"),
  effect: z.string().max(60).optional().describe("add: the effect type. change, remove and move: its id, or its type if there is only one"),
  settings: EffectSpec.shape.settings,
  listen_to: z.string().max(200).optional().describe("The track that a sidechain reacts to or a vocoder plays the notes of, empty for none"),
  on: z.boolean().optional(),
  position: z.number().int().min(1).max(maxEffects).optional().describe("Place in the chain, 1 is first"),
  from: beatField("add or change: only switch the effect on from this beat. For tapestop the beat the tape starts to slow down").optional(),
  until: beatField("add or change: until this beat. For tapestop the beat the sound comes back").optional(),
});

function listening(doc: StudioDoc, track: StudioTrack, effect: StudioEffect, name: string | undefined): StudioEffect {
  if (name === undefined) return effect;
  const source = effectDef(effect.type)?.source ?? fail(`${effectDef(effect.type)?.name ?? effect.type} can't listen to a track`);
  if (!name) return { ...effect, state: "", params: { ...effect.params, ...source.cleared } };
  const heard = findTrack(doc, name);
  if (heard.id === track.id) return fail("An effect can't listen to its own track");
  return { ...effect, state: heard.id, params: { ...effect.params, ...source.picked } };
}

function editEffect(doc: StudioDoc, track: StudioTrack, e: z.infer<typeof EffectEdit>): StudioTrack {
  if (e.action === "clear") return { ...track, effects: [], presetName: "", automation: withoutEffectLanes(track) };
  if (e.action === "all_on" || e.action === "all_off") return { ...track, effectsOn: e.action === "all_on" };
  if (!e.effect) return fail(`Say which effect to ${e.action}`);
  if (e.action === "add" && track.effects.length >= maxEffects) return fail(`A track can have ${maxEffects} effects`);
  const old = e.action === "add" ? makeEffect({ type: e.effect, settings: e.settings, on: e.on }) : findEffect(track, e.effect);
  const rest = track.effects.filter((x) => x.id !== old.id);
  if (e.action === "remove") return { ...track, effects: rest, automation: withoutEffectLanes(track, new Set(rest.map((x) => x.id))) };
  if (e.action === "move" && !e.position) return fail("Say the position to move the effect to");
  const changed = e.action === "change" ? { ...old, on: e.on ?? old.on, params: { ...old.params, ...effectSettings(old.type, e.settings ?? {}) } } : old;
  const effect = listening(doc, track, changed, e.listen_to);
  const effects = [...rest];
  effects.splice(e.position ? e.position - 1 : e.action === "add" ? rest.length : track.effects.indexOf(old), 0, effect);
  const next = { ...track, effects, effectsOn: e.action === "add" ? true : track.effectsOn };
  if (e.from === undefined && e.until === undefined) return next;
  const [from, until] = [e.from ?? 0, e.until ?? fail("Say until which beat the effect is on")];
  if (until <= from) return fail("until has to be after from");
  const key = switchKey(effect);
  return { ...next, automation: { ...next.automation, [key]: powerOver(next.automation[key] ?? [], from, until, cueKey(effect) ? false : undefined) } };
}

const LaneSpec = z.strictObject({
  track: trackField,
  what: z.enum(["volume", "pan", "reverb", "effects_blend", "effect", "pitch_correction"]).describe("reverb and effects_blend go from 0 to 1"),
  effect: z.string().max(60).optional().describe("The effect's id, or its type if there is only one"),
  setting: z.string().max(40).optional().describe(`The effect setting to move, or "on" to switch the effect on and off. For pitch_correction one of ${tuneKnobs.map((k) => `${k.key} (${k.min} to ${k.max})`).join(", ")}`),
  points: z.array(z.strictObject({ beat: beatField("Beat"), value: z.union([z.number(), z.string(), z.boolean()]), hold: z.boolean().optional().describe("Stay on this value until the next point instead of gliding") })).max(maxPoints),
  mode: z.enum(["replace", "add", "replace_range"]).default("replace").describe("replace: these become the only points, an empty list clears it. add: keep the others. replace_range: only the others between the first and last new point go"),
});

function lane(track: StudioTrack, spec: z.infer<typeof LaneSpec>): StudioTrack {
  let key: string = spec.what === "effects_blend" ? "blend" : spec.what;
  let read = (value: number | string): number => {
    const x = Number(value);
    const [low, high] = key === "pan" ? [-1, 1] : key === "volume" ? [-60, 6] : [0, 1];
    return Number.isFinite(x) && x >= low && x <= high ? x : fail(`${spec.what} goes from ${low} to ${high}`);
  };
  if (spec.what === "pitch_correction") {
    const knob = tuneKnobs.find((k) => k.key === spec.setting) ?? fail(`Say which pitch correction setting to move: ${tuneKnobs.map((k) => k.key).join(", ")}`);
    key = tuneLane(knob.key);
    read = (value) => {
      const x = Number(value);
      return Number.isFinite(x) && x >= knob.min && x <= knob.max ? x : fail(`${knob.key} goes from ${knob.min} to ${knob.max}`);
    };
  }
  if (spec.what === "effect") {
    const effect = findEffect(track, spec.effect ?? fail("Say which effect"));
    const setting = spec.setting ?? fail("Say which effect setting to move");
    if (setting === "on") {
      key = powerKey(effect.id);
      read = (value) => (value === 1 || value === "on" || value === "true" ? 1 : 0);
    } else {
      key = knobKey(effect.id, effectParam(effect.type, setting).key);
      read = (value) => paramValue(effect.type, setting, value);
    }
  }
  const fresh = spec.points.map((p): StudioPoint => ({ id: uid(), beat: p.beat, value: read(typeof p.value === "boolean" ? Number(p.value) : p.value), ...(p.hold ? { hold: true } : {}) }));
  const [first, last] = [Math.min(...fresh.map((p) => p.beat)), Math.max(...fresh.map((p) => p.beat))];
  const taken = new Set(fresh.map((p) => p.beat));
  const old = (track.automation[key] ?? []).filter((p) => (spec.mode === "add" ? !taken.has(p.beat) : spec.mode === "replace_range" && (p.beat < first || p.beat > last)));
  const points = [...old, ...fresh].sort((a, b) => a.beat - b.beat);
  const automation = Object.fromEntries(Object.entries({ ...track.automation, [key]: points }).filter(([, list]) => list.length > 0));
  return { ...track, automation };
}

export const trackTools = [
  connectorTool({
    name: "studio_add_tracks",
    title: "Add tracks",
    description:
      "Add whole tracks with their clips, notes, drum patterns, pads and effects. Track types: audio (songs, stems, vocals), instrument (notes played by a built in instrument), drums (step patterns A to H placed as clips, or notes where C2 up to G2 play kick, snare, clap, tom, hat, open hat, perc and crash), sampler (your own sounds on pads). All places and lengths are in beats from 0.",
    input: { project: projectField, tracks: z.array(TrackSpec).min(1).max(50), position: z.number().int().min(1).max(maxTracks).optional().describe("Row for the first new track, 1 is the top. Left out, they go to the bottom") },
    run: async (a, host: StudioHost) => {
      const sounds = await gatherSounds(host, soundsIn(a.tracks));
      return applied(host, a.project, `Added ${a.tracks.map((t) => t.name).join(", ")}`, (doc) => {
        const made: StudioTrack[] = [];
        for (const spec of a.tracks) made.push(makeTrack({ ...doc, tracks: [...doc.tracks, ...made] }, spec, sounds));
        return placeTracks(doc, made, a.position);
      });
    },
  }),
  connectorTool({
    name: "studio_edit_tracks",
    title: "Edit tracks",
    description: "Rename, mix, reorder, copy or delete tracks: volume, pan, reverb, mute, solo, color, instrument, swing, pitch correction, effect presets and folders. All edits go in together, only what you set changes.",
    input: {
      project: projectField,
      edits: z
        .array(
          z.strictObject({
            track: trackField,
            name: z.string().min(1).max(200).optional(),
            ...mixFields,
            group: z.string().trim().max(200).optional().describe("Name of the folder to put it in, a new name starts a new folder. Vocals / Doubles is a folder in a folder. An empty text takes it out of its folder"),
            move_to: z.number().int().min(1).max(maxTracks).optional().describe("New row, 1 is the top"),
            copy: z.boolean().optional().describe("Make a copy right below and apply the other changes to the copy"),
            delete: z.boolean().optional(),
          }),
        )
        .min(1)
        .max(100),
    },
    run: (a, host: StudioHost) =>
      applied(host, a.project, a.edits.length === 1 ? `Edited track ${a.edits[0]?.track ?? ""}` : `Edited ${a.edits.length} tracks`, (start) => {
        const ids = a.edits.map((e) => findTrack(start, e.track).id);
        return a.edits.reduce((doc, e, i) => {
          const track = findTrack(doc, ids[i] as string);
          if (e.delete) return { ...doc, tracks: doc.tracks.filter((t) => t !== track) };
          const at = doc.tracks.indexOf(track);
          const changed = withMix({ ...(e.copy ? copyTrack(track) : track), name: e.name ?? track.name }, e);
          const placed = e.copy ? placeTracks(doc, [changed], at + 2) : withTrack(doc, track.id, () => changed);
          const next = e.group === undefined ? placed : inGroup(placed, changed.id, e.group);
          return e.move_to ? placeTracks({ ...next, tracks: next.tracks.filter((t) => t.id !== changed.id) }, [findTrack(next, changed.id)], e.move_to) : next;
        }, start);
      }),
  }),
  connectorTool({
    name: "studio_edit_effects",
    title: "Edit effects",
    description: "Add, change, reorder or remove effects on tracks, or have one only on for part of the song with from and until. Types, settings and ranges are in studio_catalog. Effects run in order, first to last.",
    input: { project: projectField, edits: z.array(EffectEdit).min(1).max(200) },
    run: (a, host: StudioHost) => applied(host, a.project, "Edited effects", (doc) => a.edits.reduce((now, e) => withTrack(now, findTrack(now, e.track).id, (t) => editEffect(now, t, e)), doc)),
  }),
  connectorTool({
    name: "studio_automate",
    title: "Automate a control",
    description: "Move volume, pan, reverb, the effects blend or any effect setting over time with points at exact beats. Values glide from point to point unless hold is on. Good for fades, sweeps, builds and ducking.",
    input: { project: projectField, lanes: z.array(LaneSpec).min(1).max(100) },
    run: (a, host: StudioHost) => applied(host, a.project, "Automation", (doc) => a.lanes.reduce((now, spec) => withTrack(now, findTrack(now, spec.track).id, (t) => lane(t, spec)), doc)),
  }),
];
