import { z } from "zod";
import { connectorTool, type StudioDoc, type StudioHost, type StudioRegion } from "@runo/shared";
import { accepts, withPitch, withSpeed } from "../edits";
import { clamp, regionEnd, secondsPerBeat, uid } from "../model";
import { ClipSpec, gatherSounds, makeClip, type Sounds } from "./build";
import { deleteTime, insertTime, repeatTime, slicedAt, sourceSpan, trimmed, turned, within, without } from "./clip-math";
import { beatField, clipField, clipsFor, fail, findClip, findTrack, patternName, projectField, trackField, withClips, withTrack } from "./spec";
import { applied } from "./view";

const ClipEdit = z.strictObject({
  action: z.enum(["set", "move", "copy", "slice", "trim", "loop", "cut", "keep", "reverse", "normalize", "delete"]).describe(
    "set: change the settings below. move and copy: to a beat (to), by beats (by) or to a track (to_track). slice: cut in two at each beat in at. trim: new start (from) and end (until), the sound stays in place. loop: repeat the clip until a beat. cut: remove from..until and leave a gap. keep: remove everything outside from..until",
  ),
  clips: z.array(clipField).max(500).optional().describe("Clip ids or names"),
  track: trackField.optional().describe("Or every clip on this track"),
  name: z.string().max(200).optional(),
  gain_db: z.number().min(-60).max(24).optional(),
  fade_in: beatField("Beats").optional(),
  fade_out: beatField("Beats").optional(),
  pitch: z.number().min(-24).max(24).optional().describe("Audio: semitones from the original"),
  speed: z.number().min(0.25).max(4).optional().describe("Audio: 1 is the original speed, the pitch stays"),
  pattern: patternName.optional().describe("Drum clips"),
  to: beatField("Beat the first clip starts at, the others keep their distance").optional(),
  by: z.number().min(-100_000).max(100_000).optional().describe("Beats to shift"),
  to_track: trackField.optional(),
  times: z.number().int().min(1).max(200).optional().describe("copy: how many copies, one after another"),
  at: z.array(beatField("Beat")).max(500).optional().describe("slice: beats to cut at"),
  from: beatField("Beat").optional(),
  until: beatField("Beat").optional(),
});
type ClipEdit = z.infer<typeof ClipEdit>;

type Peaks = Map<string, number>;

function placed(doc: StudioDoc, ids: string[], e: ClipEdit, copy: boolean): StudioDoc {
  const picked = ids.map((id) => findClip(doc, id));
  const first = Math.min(...picked.map((p) => p.region.start));
  const end = Math.max(...picked.map((p) => regionEnd(p.region)));
  const step = end - first;
  const by = Math.max(-first, e.to !== undefined ? e.to - first : (e.by ?? (copy && !e.to_track ? step : 0)));
  const target = e.to_track ? findTrack(doc, e.to_track) : null;
  const added = new Map<string, StudioRegion[]>();
  for (const { track, region } of picked) {
    const to = target ?? track;
    if (!accepts(to, region, track)) fail(`"${region.name}" can't go on "${to.name}", that is ${to.type === "audio" ? "an" : "a"} ${to.type} track`);
    const turns = copy ? (e.times ?? 1) : 1;
    for (let i = 0; i < turns; i++) added.set(to.id, [...(added.get(to.id) ?? []), { ...region, id: copy ? uid() : region.id, start: region.start + by + i * step }]);
  }
  const gone = new Set(copy ? [] : ids);
  return { ...doc, tracks: doc.tracks.map((t) => ({ ...t, regions: [...t.regions.filter((r) => !gone.has(r.id)), ...(added.get(t.id) ?? [])] })) };
}

function setClip(region: StudioRegion, e: ClipEdit): StudioRegion {
  if ((e.pitch !== undefined || e.speed !== undefined) && region.kind !== "audio") fail(`"${region.name}" is not audio. Use studio_edit_notes to transpose notes`);
  if (e.pattern && region.kind !== "pattern") fail(`"${region.name}" is not a drum pattern clip`);
  let next = e.speed === undefined ? region : withSpeed(region, e.speed);
  if (e.pitch !== undefined) next = withPitch(next, e.pitch);
  return {
    ...next,
    name: e.name ?? (e.pattern && region.name === region.pattern ? e.pattern : next.name),
    gain: e.gain_db ?? next.gain,
    fadeIn: Math.min(e.fade_in ?? next.fadeIn, next.length),
    fadeOut: Math.min(e.fade_out ?? next.fadeOut, next.length),
    pattern: e.pattern ?? next.pattern,
  };
}

function looped(region: StudioRegion, until: number): StudioRegion {
  if (until <= region.start) return fail("until has to be after the clip starts");
  const span = region.loop || region.length;
  const length = until - region.start;
  return { ...region, length, loop: region.kind === "pattern" || length <= span + 1e-6 ? 0 : span };
}

function editClips(doc: StudioDoc, ids: string[], e: ClipEdit, { lengths }: Sounds, peaks: Peaks): StudioDoc {
  const spb = secondsPerBeat(doc.bpm);
  const range = (): [number, number] => (e.from !== undefined && e.until !== undefined && e.until > e.from ? [e.from, e.until] : fail(`${e.action} needs from and a later until`));
  switch (e.action) {
    case "set":
      return withClips(doc, ids, (r) => setClip(r, e));
    case "move":
    case "copy":
      return placed(doc, ids, e, e.action === "copy");
    case "slice": {
      const beats = [...(e.at ?? fail("Say which beats to slice at"))].sort((a, b) => a - b);
      return withClips(doc, ids, (r) => beats.reduce((list, beat) => list.flatMap((x) => slicedAt(x, beat, spb)), [r]));
    }
    case "trim":
      if (e.from === undefined && e.until === undefined) return fail("trim needs from, until or both");
      return withClips(doc, ids, (r) => trimmed(r, e.from, e.until, spb, lengths));
    case "loop":
      return withClips(doc, ids, (r) => looped(r, e.until ?? fail("Say until which beat to loop")));
    case "cut": {
      const [from, until] = range();
      return withClips(doc, ids, (r) => without(r, from, until, spb));
    }
    case "keep": {
      const [from, until] = range();
      return withClips(doc, ids, (r) => within(r, from, until, spb));
    }
    case "reverse":
      return withClips(doc, ids, (r) => (r.kind === "audio" ? turned(r, spb, lengths) : fail(`"${r.name}" is not audio, only audio can be reversed`)));
    case "normalize":
      return withClips(doc, ids, (r) => {
        const peak = peaks.get(r.id);
        return peak === undefined || peak <= -80 ? r : { ...r, gain: clamp(-1 - peak, -24, 24) };
      });
    case "delete":
      return withClips(doc, ids, () => []);
  }
}

export const clipTools = [
  connectorTool({
    name: "studio_add_clips",
    title: "Add clips",
    description: "Put clips on tracks that exist: notes on instrument and sampler tracks, patterns or notes on drum tracks, songs and sounds on audio tracks.",
    input: { project: projectField, clips: z.array(ClipSpec.extend({ track: trackField })).min(1).max(500) },
    run: async (a, host: StudioHost) => {
      const sounds = await gatherSounds(host, a.clips);
      return applied(host, a.project, `Added ${a.clips.length === 1 ? "a clip" : `${a.clips.length} clips`}`, (doc) =>
        a.clips.reduce((now, spec) => {
          const track = findTrack(now, spec.track);
          return withTrack(now, track.id, (t) => ({ ...t, regions: [...t.regions, makeClip(now, track, spec, sounds)] }));
        }, doc),
      );
    },
  }),
  connectorTool({
    name: "studio_edit_clips",
    title: "Edit clips",
    description: "Cut, slice, move, copy, trim, loop, reverse, normalize, rename or delete clips, and set their gain, fades, pitch and speed. Edits run in order and go in together. After a slice the left part keeps its id and the rest get new ones, so slice in one call and work on the parts in the next.",
    input: { project: projectField, edits: z.array(ClipEdit).min(1).max(200) },
    run: async (a, host: StudioHost) => {
      const { doc } = host.project(a.project);
      const sounds = await gatherSounds(host, [], doc);
      const peaks: Peaks = new Map();
      for (const e of a.edits) {
        if (e.action !== "normalize") continue;
        for (const id of clipsFor(doc, e.clips, e.track)) {
          const { region } = findClip(doc, id);
          if (region.kind !== "audio" || !region.assetId) fail(`"${region.name}" is not audio, only audio can be normalized`);
          const [from, to] = sourceSpan(region, secondsPerBeat(doc.bpm), sounds.lengths);
          peaks.set(region.id, (await host.hear(region.assetId as string, from, to)).peakDb);
        }
      }
      return applied(host, a.project, a.edits.length === 1 ? `Clip ${a.edits[0]?.action ?? "edit"}` : `${a.edits.length} clip edits`, (now) => a.edits.reduce((d, e) => editClips(d, clipsFor(d, e.clips, e.track), e, sounds, peaks), now));
    },
  }),
  connectorTool({
    name: "studio_edit_time",
    title: "Edit the whole timeline",
    description: "Change the arrangement on every track at once. insert: add empty beats at from. delete: remove from..until and close the gap. repeat: play from..until again right after, times more times. Automation and the loop range move along.",
    input: { project: projectField, action: z.enum(["insert", "delete", "repeat"]), from: beatField("Beat"), until: beatField("Beat"), times: z.number().int().min(1).max(50).default(1) },
    run: (a, host: StudioHost) => {
      if (a.until <= a.from) return fail("until has to be after from");
      const label = { insert: "Added time", delete: "Removed time", repeat: "Repeated a section" }[a.action];
      return applied(host, a.project, label, (doc) => (a.action === "insert" ? insertTime(doc, a.from, a.until - a.from) : a.action === "delete" ? deleteTime(doc, a.from, a.until) : repeatTime(doc, a.from, a.until, a.times)));
    },
  }),
];
