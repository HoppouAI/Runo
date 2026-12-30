import { sameValue, type StudioDoc, type StudioHost, type StudioProject, type StudioRegion, type StudioTrack } from "@runo/shared";
import { tuneKnobOf } from "../engine/tune-knobs";
import { drumRows } from "../engine/drums";
import { effectDef, effectValues } from "../engine/effects";
import { folderPath, groupOf, tidyGroups } from "../groups";
import { docLength, formatBars, secondsPerBeat } from "../model";
import { keyText, notesText, round, stepCount, stepsText } from "./spec";

type Detail = "brief" | "full";
const tidy = (value: Record<string, unknown>) => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false && v !== 0 && !(Array.isArray(v) && v.length === 0)));

export function clipView(r: StudioRegion, detail: Detail, waiting = false) {
  return {
    id: r.id,
    name: r.name,
    start: round(r.start),
    length: round(r.length),
    ...tidy({
      loop_every: r.loop && round(r.loop),
      gain_db: round(r.gain, 1),
      fade_in: round(r.fadeIn),
      fade_out: round(r.fadeOut),
      pitch: r.semitones,
      speed: r.rate === 1 ? undefined : round(r.rate),
      reversed: r.reversed,
      pattern: r.kind === "pattern" ? r.pattern : undefined,
      sound: r.assetId,
      skip_seconds: r.kind === "audio" ? round(r.offset) : undefined,
      vocal_notes_edited: !!r.sung,
      takes: r.takes.length,
      still_splitting: waiting,
      note_count: r.kind === "midi" ? r.notes.length : undefined,
      notes: r.kind === "midi" && detail === "full" ? notesText(r.notes.filter((n) => n.start >= r.offset - 1e-6 && n.start < r.offset + (r.loop || r.length)), r.offset, false) : undefined,
    }),
  };
}

function laneName(track: StudioTrack, key: string) {
  const tuned = tuneKnobOf(key);
  if (tuned) return `pitch_correction ${tuned.key}`;
  if (!key.startsWith("fx:")) return key;
  const [, id, name] = key.split(":");
  const effect = track.effects.find((e) => e.id === id);
  return effect ? `${effect.type} ${name}` : "";
}

export function trackView(doc: StudioDoc, track: StudioTrack, detail: Detail) {
  const splitting = new Set(doc.splits.flatMap((s) => s.assets));
  const lanes = Object.entries(track.automation).filter(([key, points]) => points.length > 0 && laneName(track, key));
  const clips = [...track.regions].sort((a, b) => a.start - b.start);
  const shown = detail === "full" ? clips : clips.slice(0, 40);
  return {
    number: doc.tracks.findIndex((t) => t.id === track.id) + 1,
    id: track.id,
    name: track.name,
    type: track.type,
    volume_db: round(track.volume, 1),
    ...tidy({
      pan: round(track.pan, 2),
      reverb: round(track.reverb, 2),
      effects_blend: track.blend < 1 ? round(track.blend, 2) || "0" : undefined,
      group: groupOf(doc, track)?.name,
      mute: track.mute,
      solo: track.solo,
      instrument: track.type === "instrument" || track.type === "drums" ? track.instrument : undefined,
      swing: round(track.swing, 2),
      sampler_mode: track.type === "sampler" ? track.samplerMode : undefined,
      pitch_correction: track.tune.on
        ? { style: track.tune.style, strength: round(track.tune.amount, 2), key: track.tune.custom ? "picked notes" : track.tune.useProjectKey ? "project" : keyText(track.tune), algorithm: track.tune.algorithm }
        : undefined,
      effects_off: !track.effectsOn,
      effects: track.effects.map((e) => ({ id: e.id, type: e.type, ...(e.on ? {} : { on: false }), ...(effectDef(e.type)?.source && e.state ? { listen_to: doc.tracks.find((t) => t.id === e.state)?.name } : {}), ...(detail === "full" ? { settings: Object.fromEntries((effectDef(e.type)?.params ?? []).map((p) => [p.key, p.options ? (p.options[Math.round(effectValues(e)[p.key] ?? 0)] ?? "") : round(effectValues(e)[p.key] ?? 0)])) } : {}) })),
      automation: lanes.map(([key, points]) => (detail === "full" ? { of: laneName(track, key), points: points.map((p) => ({ beat: round(p.beat), value: round(p.value), ...(p.hold ? { hold: true } : {}) })) } : laneName(track, key))),
      patterns:
        track.type === "drums" && detail === "full"
          ? Object.entries(track.patterns).map(([name, p]) => ({ name, bars: p?.bars, ...Object.fromEntries(drumRows.flatMap(({ key }) => (p?.steps[key]?.some((v) => v > 0) ? [[key, stepsText((p.steps[key] ?? []).slice(0, stepCount(doc, p.bars)), stepCount(doc, 1))]] : []))) }))
          : Object.keys(track.patterns).join(" "),
      pads: track.pads.flatMap((p, i) => (p.assetId ? [{ pad: i + 1, name: p.name, sound: p.assetId, ...(detail === "full" ? tidy({ start: p.start, end: p.end === 1 ? undefined : p.end, gain_db: p.gain, pitch: p.semitones, held: !p.oneShot }) : {}) }] : [])),
    }),
    clips: shown.map((r) => clipView(r, detail, !!r.assetId && splitting.has(r.assetId))),
    ...(shown.length < clips.length ? { more_clips: clips.length - shown.length } : {}),
  };
}

export function projectView(host: StudioHost, { id, title, doc }: StudioProject, detail: Detail = "brief") {
  const beats = docLength(doc);
  const { master, cycle } = doc;
  return {
    id,
    title,
    page: host.page(id),
    bpm: round(doc.bpm, 2),
    beats_per_bar: doc.beatsPerBar,
    key: keyText(doc),
    length: { beats: round(beats), bars: Math.ceil(beats / doc.beatsPerBar - 1e-6), seconds: round(beats * secondsPerBeat(doc.bpm), 1), ends_at: formatBars(beats, doc.beatsPerBar) },
    master: { volume_db: round(master.volume, 1), look: master.preset || "none", ...(master.preset ? { strength: round(master.intensity, 2) } : {}), ...(master.eqOn ? { eq: { low: master.low, mid: master.mid, high: master.high } } : {}) },
    ...(cycle.on ? { loop: { from: round(cycle.start), until: round(cycle.end) } } : {}),
    ...(doc.notes ? { lyrics: detail === "full" ? doc.notes : `${doc.notes.slice(0, 200)}${doc.notes.length > 200 ? "..." : ""}` } : {}),
    ...(doc.groups.length > 0 ? { groups: doc.groups.map((g) => ({ name: g.name, ...tidy({ inside: folderPath(doc, g.parentId) || undefined }), volume_db: round(g.volume, 1), ...tidy({ mute: g.mute, solo: g.solo }) })) } : {}),
    tracks: doc.tracks.map((t) => trackView(doc, t, detail)),
  };
}

export function applied(host: StudioHost, id: string, label: string, change: (doc: StudioDoc) => StudioDoc, whole = false) {
  let before = host.project(id).doc;
  const after = host.edit(id, label, (doc) => {
    before = doc;
    return tidyGroups(change(doc));
  });
  return whole ? { done: true, ...projectView(host, after) } : changedView(host, before, after);
}

function changedView(host: StudioHost, before: StudioDoc, { id, doc }: StudioProject) {
  const old = new Map(before.tracks.map((t) => [t.id, t]));
  const changed = doc.tracks.filter((t) => !sameValue(t, old.get(t.id)));
  const removed = before.tracks.filter((t) => !doc.tracks.some((x) => x.id === t.id)).map((t) => t.name);
  return {
    ...(sameValue(before, doc) ? { note: "Nothing changed" } : { done: true }),
    page: host.page(id),
    ...(changed.length > 0 ? { changed_tracks: changed.slice(0, 12).map((t) => trackView(doc, t, "brief")) } : {}),
    ...(changed.length > 12 ? { more_changed: changed.length - 12 } : {}),
    ...(removed.length > 0 ? { removed_tracks: removed } : {}),
  };
}
