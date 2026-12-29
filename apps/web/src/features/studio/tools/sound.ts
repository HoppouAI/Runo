import { z } from "zod";
import { connectorTool, idField, SepPart, SplitModel, splitModelChoice, SplitTarget, type StudioDoc, type StudioExportPart, type StudioHost, type StudioMixPart } from "@runo/shared";
import { isHeard } from "../groups";
import { docLength, regionEnd, secondsPerBeat } from "../model";
import { settleSplit, withStems } from "../split-doc";
import { sourceSpan } from "./clip-math";
import { gatherSounds } from "./build";
import { beatField, clipField, fail, findClip, findTrack, keyText, projectField, round, trackField } from "./spec";

const partName = (text: string) => text.replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").trim().slice(0, 200) || "Audio";

function notWaiting(doc: StudioDoc) {
  if (doc.tracks.some((t) => t.regions.some((r) => r.assetId && doc.splits.some((s) => s.assets.includes(r.assetId as string))))) fail("Some stems are still being split, wait for them first");
}

function span(doc: StudioDoc, from?: number, until?: number): [number, number] {
  const [a, b] = [from ?? 0, Math.min(until ?? Infinity, docLength(doc))];
  return b > a ? [a, b] : fail("There is nothing to hear there");
}

const stemPart = (doc: StudioDoc, id: string, title: string, from: number, to: number): StudioExportPart => {
  const at = doc.tracks.findIndex((t) => t.id === id);
  return { name: partName(`${title}${String(at + 1).padStart(2, "0")} ${doc.tracks[at]?.name ?? "Track"}`), trackIds: [id], master: false, from, to, tail: 2, trim: false };
};

const heardOn = (doc: StudioDoc) => doc.tracks.filter((t) => t.regions.length > 0 && isHeard(doc, t));

function mixNotes(mix: StudioMixPart) {
  const notes: string[] = [];
  if (mix.peakDb > -0.3) notes.push("The mix is at or over full level and may distort. Turn the master or the loudest tracks down.");
  if (mix.lufs < -20) notes.push("The mix is quiet. A master look or more master volume brings it up. Streaming services play songs near -14 LUFS, and most released songs are louder than that.");
  if (mix.lufs > -8) notes.push("The mix is very loud and may sound squashed.");
  if (mix.correlation < 0) notes.push("Left and right cancel each other out, it will sound thin on one speaker. Look at wide effects and doubled tracks.");
  return notes;
}

export const soundTools = [
  connectorTool({
    name: "studio_listen",
    title: "Listen to a sound",
    description: "Measure an audio clip or a Studio sound: length, tempo, key, peak and loudness. Use it to match the project tempo and key to a recording.",
    input: { project: projectField.optional(), clip: clipField.optional(), sound: idField("Or a Studio sound id").optional() },
    read: true,
    run: async (a, host: StudioHost) => {
      const show = (heard: Awaited<ReturnType<StudioHost["hear"]>>) => ({ length_seconds: round(heard.seconds, 2), bpm: heard.bpm, key: heard.key ? keyText(heard.key) : "unclear", peak_db: heard.peakDb, loudness_db: heard.loudnessDb });
      if (a.sound) return show(await host.hear(a.sound));
      if (!a.project || !a.clip) return fail("Say a project and a clip, or a sound");
      const { doc } = host.project(a.project);
      const { region } = findClip(doc, a.clip);
      if (!region.assetId) return fail(`"${region.name}" is not audio`);
      const { lengths } = await gatherSounds(host, [], doc);
      const [from, to] = sourceSpan(region, secondsPerBeat(doc.bpm), lengths);
      const heard = await host.hear(region.assetId, from, to);
      return { ...show(heard), length_seconds: round(to - from, 2), ...(region.rate !== 1 || region.semitones ? { note: `These are for the original recording. The clip plays at speed ${round(region.rate)} and ${region.semitones} semitones` } : {}) };
    },
  }),
  connectorTool({
    name: "studio_split_stems",
    title: "Split a clip into stems",
    description:
      "Take an audio clip apart into vocals, drums, bass, guitar, piano and the rest. New tracks appear under the original right away and fill in when the split is done. Use wait_for with the returned job. Needs the graphics card, a full song takes a few minutes or less.",
    input: {
      project: projectField,
      clip: clipField.optional(),
      track: trackField.optional().describe("Or all clips of the same recording on this track"),
      split: z.enum(["everything", "one", "parts"]).default("everything").describe("everything: every stem. one: take target out and keep the rest as a second track. parts: only the parts listed"),
      target: SplitTarget.optional().describe("For one"),
      parts: z.array(SepPart).max(SepPart.options.length).optional().describe("For parts"),
      dry: z.boolean().default(false).describe("Also take reverb and echo off the vocals"),
      model: SplitModel,
      mute_original: z.boolean().default(true),
    },
    run: async (a, host: StudioHost) => {
      const { doc } = host.project(a.project);
      const first = a.clip ? findClip(doc, a.clip).region : findTrack(doc, a.track ?? fail("Say a clip or a track")).regions.find((r) => r.assetId);
      const assetId = first?.assetId ?? fail("There is no audio there to split");
      if (doc.splits.some((s) => s.assets.includes(assetId))) return fail("That audio is still being split");
      if (doc.tracks.length >= 100) return fail("A project can have 100 tracks, remove some first");
      if (a.split === "one" && !a.target) return fail("Say the target to take out");
      const ids = a.clip ? [first?.id as string] : findTrack(doc, a.track as string).regions.filter((r) => r.assetId === assetId).map((r) => r.id);
      const { seconds } = await host.asset(assetId);
      const mode = { everything: "auto", one: "split", parts: "advanced" }[a.split] as "auto" | "split" | "advanced";
      const start = await host.split(assetId, { mode, target: a.target, parts: a.parts ?? [], dry: a.dry, ...splitModelChoice(a.model), projectId: a.project, name: (first?.name ?? "").slice(0, 160), seconds });
      const after = host.edit(a.project, `Split ${first?.name ?? "a clip"} into stems`, (now) => withStems(now, ids, start, a.mute_original));
      host.settleSplit(a.project, start.jobId, (now, landed, ready) => settleSplit(now, start.jobId, { landed, ready: new Set(ready) }));
      const own = new Set(start.stems.map((s) => s.assetId));
      return {
        job: start.jobId,
        status: "running",
        next: "Call wait_for with this job, then studio_get to see the tracks. Silent stems are taken away again.",
        page: host.page(a.project),
        new_tracks: after.doc.tracks.filter((t) => t.regions.some((r) => r.assetId && own.has(r.assetId))).map((t) => ({ id: t.id, name: t.name })),
      };
    },
  }),
  connectorTool({
    name: "studio_check_mix",
    title: "Check the mix",
    description: "Render the project and measure it, since you can't hear it: loudness in LUFS, peak, stereo width, tone per band and level bar by bar, for the mix and if wanted each track. Compare the numbers between tracks and before and after changes.",
    input: { project: projectField, tracks: z.boolean().default(true).describe("Also measure every track that can be heard"), from: beatField("Beat").optional(), until: beatField("Beat").optional() },
    read: true,
    run: (a, host: StudioHost) => {
      const { doc, title } = host.project(a.project);
      notWaiting(doc);
      const [from, to] = span(doc, a.from, a.until);
      const each = a.tracks ? heardOn(doc).slice(0, 40) : [];
      const parts: StudioExportPart[] = [{ name: partName(title), trackIds: null, master: true, from, to, tail: 0, trim: false }, ...each.map((t) => ({ ...stemPart(doc, t.id, "", from, to), tail: 0 }))];
      return host.settle(`Checking ${title}`, async (inner) => {
        const [mix, ...rest] = await inner.measure(doc, parts);
        if (!mix) return fail("The mix could not be measured");
        const view = (m: StudioMixPart) => ({ loudness_lufs: m.lufs, peak_db: m.peakDb, stereo_correlation: m.correlation, bands_db: m.bands });
        return {
          mix: { ...view(mix), level_per_bar_db: mix.bars },
          first_bar_at_beat: from,
          ...(mixNotes(mix).length > 0 ? { notes: mixNotes(mix) } : {}),
          reading: "Bands are how much of the sound sits in each range compared to the whole. Correlation 1 is mono, 0 is very wide, below 0 cancels out. Track numbers are with their own volume and effects, before the master.",
          tracks: rest.map((m, i) => ({ id: each[i]?.id, name: each[i]?.name, ...view(m) })),
        };
      });
    },
  }),
  connectorTool({
    name: "studio_export",
    title: "Export audio",
    description: "Render to WAV and get download links that work for an hour. mix: the finished song. stems: every track on its own. track or clip: just that one. to_library: put the mastered mix in the person's Runo library as a song.",
    input: {
      project: projectField,
      what: z.enum(["mix", "stems", "track", "clip", "to_library"]).default("mix"),
      track: trackField.optional(),
      clip: clipField.optional(),
      title: z.string().trim().min(1).max(120).optional().describe("Name for the file or the song"),
    },
    run: (a, host: StudioHost) => {
      const { doc, title: own } = host.project(a.project);
      const title = a.title ?? own;
      notWaiting(doc);
      const library = a.what === "to_library";
      let source = doc;
      let parts: StudioExportPart[];
      if (a.what === "clip") {
        const { track, region } = findClip(doc, a.clip ?? fail("Say which clip"));
        source = { ...doc, tracks: [{ ...track, regions: [region], effects: [], reverb: 0, automation: {}, volume: 0, pan: 0, mute: false, tune: { ...track.tune, on: false } }] };
        parts = [{ name: partName(a.title ?? region.name), trackIds: [track.id], master: false, from: region.start, to: regionEnd(region), tail: region.kind === "audio" ? 0 : 1, trim: false }];
      } else {
        const [from, to] = span(doc);
        const tracks = a.what === "track" ? [findTrack(doc, a.track ?? fail("Say which track"))] : doc.tracks.filter((t) => t.regions.length > 0);
        parts = a.what === "mix" || library ? [{ name: partName(title), trackIds: null, master: true, from, to, tail: 6, trim: true }] : tracks.map((t) => stemPart(doc, t.id, `${title} `, from, to));
      }
      return host.settle(`Exporting ${title}`, async (inner) => {
        const made = await inner.export({ doc: source, parts, title, library });
        return made.song ? { song: made.song.id, job: made.song.job, next: "The song is in the library under Uploads. wait_for with the job says when it is ready to play." } : { files: made.files };
      });
    },
  }),
];
