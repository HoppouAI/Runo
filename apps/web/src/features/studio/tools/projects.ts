import { z } from "zod";
import { connectorTool, idField, museSounds, StudioDoc, type StudioHost } from "@runo/shared";
import { withSpeed } from "../edits";
import { beatStarters, drumKits, drumRows } from "../engine/drums";
import { effectDefs } from "../engine/effects";
import { effectPresets } from "../engine/fx-presets";
import { masterLooks } from "../engine/master";
import { instruments } from "../engine/instruments";
import { tuneStyles } from "../engine/tune-styles";
import { retempo } from "../model";
import { songDoc } from "../song-doc";
import { gatherSounds, levelField, makeTrack, soundsIn, TrackSpec } from "./build";
import { alike, beatField, fail, findTrack, keyField, keyOfText, projectField, trackField } from "./spec";
import { applied, projectView, trackView } from "./view";

const bpmField = z.number().min(20).max(400);
const barField = z.number().int().min(1).max(16);
const titleField = z.string().trim().min(1).max(120);
const lyricsField = z.string().max(50_000);

const toneField = z.number().min(-12).max(12).optional();
const MasterSpec = z.strictObject({
  volume_db: levelField.optional(),
  look: z.string().max(40).optional().describe("Master look from studio_catalog, or none"),
  strength: z.number().min(0).max(1).optional().describe("How hard the look is pushed"),
  eq: z.strictObject({ low: toneField, mid: toneField, high: toneField }).optional().describe("Tone in dB"),
});

function lookId(name: string) {
  if (/^(none|off)?$/i.test(name.trim())) return "";
  return (masterLooks.find((l) => l.id === name || alike(l.name, name)) ?? fail(`There is no master look "${name}". There are: ${masterLooks.map((l) => l.id).join(", ")}, none`)).id;
}

const catalog = {
  effects: () =>
    effectDefs.map((d) => ({
      type: d.type,
      name: d.name,
      group: d.category,
      about: d.blurb,
      ...(d.source ? { listen_to: `Another track, by name: ${d.source.label.toLowerCase()}. Set it with studio_edit_effects` } : {}),
      settings: Object.fromEntries(d.params.map((p) => [p.key, p.options ? `${p.options.join(" | ")} (starts at ${p.options[p.value] ?? p.value})` : `${p.min} to ${p.max}${p.unit ? ` ${p.unit}` : ""} (starts at ${p.value})`])),
    })),
  effect_presets: () => effectPresets.map((p) => ({ name: p.name, for: p.category, about: p.blurb, uses: p.effects.map(([type]) => type).join(", ") })),
  instruments: () => [...museSounds.map((i) => ({ id: i.id, name: i.name, group: i.category })), ...instruments.map((i) => ({ id: i.id, name: i.name, group: `Runo's own ${i.category}` }))],
  drum_kits: () => ({ kits: drumKits.map((k) => ({ id: k.id, name: k.name })), sounds: drumRows.map((r) => `${r.key}: ${r.label}`) }),
  drum_beats: () => beatStarters.map((b) => ({ name: b.name, bpm: b.bpm, kit: b.kit })),
  pitch_styles: () => tuneStyles.map((s) => ({ id: s.id, name: s.name, group: s.group, about: s.blurb })),
  master_looks: () => masterLooks.map((l) => ({ id: l.id, name: l.name, about: l.blurb })),
};
const catalogParts = Object.keys(catalog) as [keyof typeof catalog, ...(keyof typeof catalog)[]];

export const projectTools = [
  connectorTool({
    name: "studio_list_projects",
    title: "List Studio projects",
    description: "The person's Studio projects, newest first.",
    input: { search: z.string().max(120).optional().describe("Part of the title") },
    read: true,
    run: ({ search }, host: StudioHost) => {
      const wanted = search?.trim().toLowerCase() ?? "";
      return { projects: host.projects().filter((p) => p.title.toLowerCase().includes(wanted)).slice(0, 100).map((p) => ({ id: p.id, title: p.title, bpm: p.bpm, tracks: p.tracks, updated: p.updatedAt, page: host.page(p.id) })) };
    },
  }),
  connectorTool({
    name: "studio_get",
    title: "Look at a Studio project",
    description: "Everything in a project: tempo, key, master, tracks, clips and effects. detail full adds every note, drum pattern, effect setting and automation point. Name tracks to only see those.",
    input: { project: projectField, detail: z.enum(["brief", "full"]).default("brief"), tracks: z.array(trackField).max(100).optional() },
    read: true,
    run: ({ project, detail, tracks }, host: StudioHost) => {
      const found = host.project(project);
      const view = projectView(host, found, detail);
      return tracks?.length ? { ...view, tracks: tracks.map((t) => trackView(found.doc, findTrack(found.doc, t), detail)) } : view;
    },
  }),
  connectorTool({
    name: "studio_catalog",
    title: "Studio sounds and effects",
    description: "What Studio has to pick from, with ids and setting ranges. Look here before using an effect, instrument, drum kit, preset, pitch correction style or master look.",
    input: { parts: z.array(z.enum(catalogParts)).min(1).max(catalogParts.length), search: z.string().max(60).optional().describe("Only entries with this text") },
    read: true,
    run: ({ parts, search }) => {
      const wanted = search?.trim().toLowerCase();
      return Object.fromEntries(
        parts.map((part) => {
          const list = catalog[part]();
          return [part, wanted && Array.isArray(list) ? list.filter((x) => JSON.stringify(x).toLowerCase().includes(wanted)) : list];
        }),
      );
    },
  }),
  connectorTool({
    name: "studio_create",
    title: "Start a Studio project",
    description: "Make a new Studio project, empty or with whole tracks (clips, notes, drum patterns, effects) in one go. See studio_add_tracks for how tracks work.",
    input: {
      title: titleField,
      bpm: bpmField.default(120),
      beats_per_bar: barField.default(4),
      key: keyField.default("none"),
      lyrics: lyricsField.default(""),
      tracks: z.array(TrackSpec).max(100).default([]),
    },
    run: async (a, host: StudioHost) => {
      const doc = StudioDoc.parse({ bpm: a.bpm, beatsPerBar: a.beats_per_bar, ...keyOfText(a.key), notes: a.lyrics });
      const sounds = await gatherSounds(host, soundsIn(a.tracks));
      for (const spec of a.tracks) doc.tracks = [...doc.tracks, makeTrack(doc, spec, sounds)];
      return { made: true, ...projectView(host, host.create(a.title, StudioDoc.parse(doc))) };
    },
  }),
  connectorTool({
    name: "studio_open_song",
    title: "Open a song in Studio",
    description: "Make a new Studio project from a library song, with its audio, tempo, key and lyrics filled in. To add a song to a project that exists, use studio_add_tracks or studio_add_clips with the song's id.",
    input: { song: idField("Song id from search_songs"), title: titleField.optional() },
    run: async (a, host: StudioHost) => {
      const song = await host.song(a.song);
      const { title, doc } = songDoc(song, song.id, song.seconds);
      return { made: true, ...projectView(host, host.create(a.title ?? title, doc)) };
    },
  }),
  connectorTool({
    name: "studio_project_settings",
    title: "Change project settings",
    description: "Title, tempo, beats in a bar, key, lyrics, the loop range and the master bus of a project. Notes and drums follow a new tempo. Audio keeps its speed unless stretch_audio is on.",
    input: {
      project: projectField,
      title: titleField.optional(),
      bpm: bpmField.optional(),
      stretch_audio: z.boolean().default(false).describe("Speed audio clips up or down with the new tempo, the pitch stays"),
      beats_per_bar: barField.optional(),
      key: keyField.optional(),
      lyrics: lyricsField.optional(),
      loop: z.strictObject({ on: z.boolean().default(true), from: beatField("Beat"), until: beatField("Beat") }).optional(),
      master: MasterSpec.optional(),
    },
    run: (a, host: StudioHost) => {
      if (a.title) host.rename(a.project, a.title);
      if (a.loop && a.loop.until <= a.loop.from) fail("The loop has to end after it starts");
      return applied(host, a.project, "Project settings", (doc) => {
        let next = doc;
        if (a.bpm && a.bpm !== doc.bpm) {
          const { bpm } = a;
          next = retempo(doc, bpm);
          if (a.stretch_audio) next = { ...next, tracks: next.tracks.map((t) => ({ ...t, regions: t.regions.map((r) => (r.kind === "audio" ? withSpeed(r, (r.rate * bpm) / doc.bpm) : r)) })) };
        }
        const { master } = a;
        return {
          ...next,
          ...(a.key ? keyOfText(a.key) : {}),
          beatsPerBar: a.beats_per_bar ?? next.beatsPerBar,
          notes: a.lyrics ?? next.notes,
          cycle: a.loop ? { on: a.loop.on, start: a.loop.from, end: a.loop.until } : next.cycle,
          master: master
            ? {
                ...next.master,
                volume: master.volume_db ?? next.master.volume,
                preset: master.look === undefined ? next.master.preset : lookId(master.look),
                intensity: master.strength ?? next.master.intensity,
                ...(master.eq ? { eqOn: true, low: master.eq.low ?? next.master.low, mid: master.eq.mid ?? next.master.mid, high: master.eq.high ?? next.master.high } : {}),
              }
            : next.master,
        };
      }, true);
    },
  }),
  connectorTool({
    name: "studio_duplicate_project",
    title: "Copy a project",
    description: "Make a copy of a Studio project, good before trying something big.",
    input: { project: projectField, title: titleField.optional() },
    run: async (a, host: StudioHost) => {
      const copy = await host.duplicate(a.project);
      if (a.title) host.rename(copy.id, a.title);
      return { id: copy.id, title: a.title ?? copy.title, page: host.page(copy.id) };
    },
  }),
  connectorTool({
    name: "studio_delete_project",
    title: "Delete a project",
    description: "Move a Studio project to the trash. The person can put it back from the Studio page for 30 days, after that it is gone with its recordings. Ask the person first.",
    input: { project: projectField },
    danger: true,
    run: async (a, host: StudioHost) => {
      const { title } = host.project(a.project);
      await host.remove(a.project);
      return { deleted: title };
    },
  }),
  connectorTool({
    name: "studio_history",
    title: "See recent edits",
    description: "The last edits made to a project through this connector, newest first.",
    input: { project: projectField },
    read: true,
    run: (a, host: StudioHost) => {
      host.project(a.project);
      return { edits: host.history(a.project).map(({ label, undone, at }) => ({ edit: label, at, ...(undone ? { undone } : {}) })) };
    },
  }),
  connectorTool({
    name: "studio_undo",
    title: "Undo edits",
    description: "Take back the last edits made through this connector. Changes the person made since then stay.",
    input: { project: projectField, steps: z.number().int().min(1).max(40).default(1) },
    run: (a, host: StudioHost) => {
      const { project, labels } = host.undo(a.project, a.steps);
      return labels.length > 0 ? { undone: labels, ...projectView(host, project) } : { note: "There is nothing to undo" };
    },
  }),
];
