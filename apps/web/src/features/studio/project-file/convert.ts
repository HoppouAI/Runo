import { museGrand, museSound, StudioDoc, StudioGroup, StudioPad, StudioTake, StudioTune, studioColors, studioPatternNames, type StudioMaster, type StudioNote, type StudioPoint, type StudioPresetSave, type StudioRegion, type StudioScale, type StudioTrack } from "@runo/shared";
import { padPitch } from "../engine/schedule";
import { tidyGroups } from "../groups";
import { clamp, gainToDb, newRegion, newTrack, scaleLabels, scaleNotes, uid } from "../model";
import { presetOf } from "../presets";
import { readKey } from "../song-doc";
import { matchEffect } from "./effects";
import { patternsOf } from "./patterns";
import { kitSamples, type SourceProject, type SourceRegion, type SourceTrack, type SourceTune } from "./source";

export type MidiSample = { notes: StudioNote[]; bpm: number };
type Samples = { audio: Map<string, string>; midi: Map<string, MidiSample> };

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const toDb = (gain: number) => clamp(gainToDb(gain), -60, 24);
const glidePoints = 5;

function rounded(points: { position: number; value: number }[]) {
  const sorted = [...points].sort((a, b) => a.position - b.position);
  return sorted.flatMap((point, i) => {
    const next = sorted[i + 1];
    const [from, to] = [Math.sqrt(Math.max(0, point.value)), Math.sqrt(Math.max(0, next?.value ?? 0))];
    if (!next || next.position - point.position < 0.1 || Math.abs(from - to) < 0.08) return [point];
    const steps = Array.from({ length: glidePoints - 1 }, (_, k) => (k + 1) / glidePoints);
    return [point, ...steps.map((s) => ({ position: point.position + (next.position - point.position) * s, value: (from + (to - from) * s) ** 2 }))];
  });
}

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function nearestColor(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const from = rgb(hex);
  const far = (color: string) => rgb(color).reduce((sum, c, i) => sum + (c - (from[i] ?? 0)) ** 2, 0);
  return [...studioColors].sort((a, b) => far(a) - far(b))[0] ?? null;
}

const instrumentWords: [RegExp, string][] = [
  [/808/, "808"],
  [/synthbass|bass.*synth/, museSound(38)],
  [/subbass/, "sub"],
  [/bass/, museSound(33)],
  [/electricpiano|epiano|rhodes|wurl/, museSound(4)],
  [/clav/, museSound(7)],
  [/harpsi/, museSound(6)],
  [/church|pipe/, museSound(19)],
  [/organ/, museSound(16)],
  [/musicbox/, museSound(10)],
  [/kalimba/, museSound(108)],
  [/vibra|vibes/, museSound(11)],
  [/xylo/, museSound(13)],
  [/marimba|mallet/, museSound(12)],
  [/celesta/, museSound(8)],
  [/bell|glock/, museSound(9)],
  [/ukulele/, museSound(24, 8)],
  [/overdrive/, museSound(29)],
  [/distort|heavy/, museSound(30)],
  [/nylon|classicalguitar/, museSound(24)],
  [/electricguitar|cleanguitar/, museSound(27)],
  [/guitar/, museSound(25)],
  [/pizz/, museSound(45)],
  [/synthstring/, museSound(50)],
  [/violin/, museSound(40)],
  [/viola/, museSound(41)],
  [/cello/, museSound(42)],
  [/string|orchestra/, museSound(48)],
  [/trumpet/, museSound(56)],
  [/trombone/, museSound(57)],
  [/tuba/, museSound(58)],
  [/sax/, museSound(65)],
  [/brass|horn/, museSound(61)],
  [/clarinet/, museSound(71)],
  [/oboe/, museSound(68)],
  [/flute|wind|recorder/, museSound(73)],
  [/choir|voice|vocal/, museSound(52)],
  [/pad|ambient/, museSound(89)],
  [/chip|8bit|game/, "chip"],
  [/square/, museSound(80)],
  [/lead|saw|synth|pluck/, museSound(81)],
];

const kitWords: [RegExp, string][] = [[/trap|808/, "kit-trap"], [/house|909|edm|techno/, "kit-house"], [/acoustic|rock|studio|live|jazz/, "kit-band"], [/lofi|dust|vinyl|boombap/, "kit-dusty"], [/chip|8bit/, "kit-chip"]];
const drumLanes: [number[], number][] = [[[35, 36], 0], [[38, 40], 1], [[39], 2], [[41, 43, 45, 47, 48, 50], 3], [[42, 44], 4], [[46], 5], [[49, 51, 52, 53, 55, 57, 59], 7]];
const drumPitch = (pitch: number) => padPitch + (drumLanes.find(([from]) => from.includes(pitch))?.[1] ?? 6);
const isDrums = (track: SourceTrack) => /drum|kit$|kits$|percussion/.test(plain(`${track.type}`)) || /drum|kit$|percussion/.test(plain(track.soundbank));

const tunes: Record<string, string> = { classic: "classic", natural: "soft", third: "third", duet: "double", bigharmony: "stack", robot: "android", telephone: "phone" };
const scales: Record<string, StudioScale> = { major: "major", minor: "minor", naturalminor: "minor", chromatic: "chromatic", majorpentatonic: "majorPentatonic", minorpentatonic: "minorPentatonic", ...Object.fromEntries((Object.keys(scaleLabels) as StudioScale[]).map((s) => [s.toLowerCase(), s])) };

function readTonic(tonic: string) {
  const m = /^(?:tonic_)?([A-G])(s|#|b)?/.exec(tonic);
  if (!m) return 0;
  return (({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[m[1] as "C"] + (m[2] === "b" ? 11 : m[2] ? 1 : 0)) % 12;
}

function readTune(tune: SourceTune | null) {
  if (!tune?.slug) return StudioTune.parse({});
  const key = readTonic(tune.tonic);
  const scale = scales[plain(tune.scale.replace(/^scale_/, ""))] ?? "chromatic";
  const wanted = new Set(tune.targetNotes);
  const usual = scaleNotes(key, scale);
  const same = wanted.size === 0 || (wanted.size === usual.size && [...wanted].every((n) => usual.has(n)));
  return StudioTune.parse({
    on: !tune.bypass,
    style: tunes[plain(tune.slug)] ?? "classic",
    amount: clamp(1 - (tune.responseTime - 0.003) / 0.108, 0, 1),
    useProjectKey: false,
    key,
    scale,
    custom: same ? null : Array.from({ length: 12 }, (_, n) => wanted.has(n)),
    algorithm: /formant/i.test(tune.algorithm) ? "natural" : /latency|live/i.test(tune.algorithm) ? "live" : "clean",
    harmony: clamp(tune.mix, 0, 1),
  });
}

const looks: [RegExp, string][] = [[/cdmaster|universal/, "polished"], [/fire|bassboost/, "loud"], [/clar|bright/, "bright"], [/tape/, "warm"], [/natural/, "gentle"], [/spatial|wide/, "wide"], [/cinema/, "deep"], [/punch/, "tight"]];

function readMaster({ mastering, volume }: SourceProject["settings"]): Partial<StudioMaster> {
  const base = toDb(volume);
  if (!mastering?.preset || mastering.preset === "none" || mastering.bypass) return { volume: base };
  const slug = plain(mastering.preset);
  const band = (gain: number) => clamp(gain, -12, 12);
  const [low, mid, high] = [band(mastering.lowFreqGain), band(mastering.midFreqGain), band(mastering.highFreqGain)];
  return {
    volume: clamp(base + mastering.inputGain, -60, 24),
    preset: looks.find(([word]) => word.test(slug))?.[1] ?? "balanced",
    intensity: clamp(mastering.intensity / 100, 0, 1),
    eqOn: !mastering.eqBypass && (low !== 0 || mid !== 0 || high !== 0),
    low,
    mid,
    high,
  };
}

function lyricsOf(value: unknown): string {
  if (typeof value === "string") return value;
  const inside = value && typeof value === "object" ? (value as { content?: unknown; text?: unknown }) : {};
  return typeof inside.content === "string" ? inside.content : typeof inside.text === "string" ? inside.text : "";
}

const list = (items: Iterable<string>) => [...new Set(items)].join(", ");
const words = (slug: string) => slug.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());

export function convertProject(source: SourceProject, samples: Samples) {
  const { settings } = source;
  const { bpm: sourceBpm, signature } = settings.metronome;
  const bpm = clamp(sourceBpm, 20, 400);
  const spb = 60 / bpm;
  const bar = Math.round((signature.notesCount * 4) / signature.noteValue);
  const doc = StudioDoc.parse({ bpm, beatsPerBar: clamp(Number.isFinite(bar) ? bar : 4, 1, 16), ...readKey(settings.key) });
  const beat = (seconds: number) => clamp(seconds / spb, 0, 100_000);
  const ride = (points: { position: number; value: number }[], map: (v: number) => number): StudioPoint[] => points.map((p) => ({ id: uid(), beat: beat(p.position), value: map(p.value) })).sort((a, b) => a.beat - b.beat);
  const lost = { audio: new Set<string>(), echo: new Set<string>(), effects: new Set<string>(), swapped: new Set<string>(), pitch: new Set<string>(), patterns: new Set<string>(), tune: new Set<string>(), played: new Set<string>(), sampler: new Set<string>() };

  const timing = (r: SourceRegion) => {
    const early = Math.max(0, r.loopLength > 0 ? 0 : -r.sampleOffset, -r.startPosition);
    const start = r.startPosition + early;
    const seconds = r.endPosition - start;
    const loop = r.loopLength > 0 && r.loopLength < seconds - 0.001 ? r.loopLength : 0;
    const fadeIn = clamp(r.fadeIn - early, 0, Math.max(0, seconds));
    return { start: beat(start), seconds, offset: Math.max(0, r.sampleOffset + early), loop: beat(loop), fadeIn: beat(fadeIn), fadeOut: beat(clamp(r.fadeOut, 0, Math.max(0, seconds - fadeIn))) };
  };

  const notesOf = (midi: MidiSample, drums: boolean, shift = 0) => {
    const scale = midi.bpm > 0 ? bpm / midi.bpm : 1;
    return midi.notes.map((n) => ({ ...n, id: uid(), start: n.start * scale, length: Math.max(0.01, n.length * scale), pitch: drums ? drumPitch(n.pitch) : clamp(n.pitch + shift, 0, 127) }));
  };

  const takesOf = (r: SourceRegion, offset: number, rate: number): Pick<StudioRegion, "takes" | "take"> => {
    const takes = r.takeList.flatMap((t) => {
      const assetId = samples.audio.get(t.sampleId);
      const from = offset + (t.sampleOffset ?? r.sampleOffset) - r.sampleOffset;
      return assetId ? [StudioTake.parse({ id: uid(), name: t.name.slice(0, 200), assetId, offset: Math.max(0, from) / rate })] : [];
    });
    const take = takes.find((t) => t.assetId === samples.audio.get(r.sampleId))?.id ?? "";
    return take && takes.length > 1 ? { takes: takes.slice(0, 100), take } : { takes: [], take: "" };
  };

  const region = (r: SourceRegion, track: SourceTrack, drums: boolean): StudioRegion | null => {
    const { start, seconds, offset, loop, fadeIn, fadeOut } = timing(r);
    const length = seconds / spb;
    if (length < 0.01) return null;
    const name = (r.name || track.name || "Clip").slice(0, 200);
    const midi = samples.midi.get(r.sampleId);
    if (midi) {
      return newRegion({ kind: "midi", name, start, length, loop, offset: offset / spb, notes: notesOf(midi, drums, Math.round(r.pitchShift)) });
    }
    const assetId = samples.audio.get(r.sampleId);
    if (!assetId) {
      lost.audio.add(track.name || "Unnamed track");
      return null;
    }
    if (r.pitchTimeCorrection || r.takeList.some((t) => t.pitchTimeCorrection)) lost.pitch.add(track.name || "Unnamed track");
    const rate = clamp(Math.abs(r.playbackRate) || 1, 0.25, 4);
    return newRegion({ kind: "audio", name, start, length, loop, assetId, reversed: r.playbackRate < 0, offset: offset / rate, gain: toDb(r.gain), fadeIn, fadeOut, rate, semitones: clamp(r.pitchShift, -24, 24), ...takesOf(r, offset, rate) });
  };

  const groups = new Map(settings.trackGroups.slice(0, 100).map((g, i) => [g.id, StudioGroup.parse({ id: uid(), name: (g.name.trim() || `Group ${i + 1}`).slice(0, 200), volume: toDb(g.volume), mute: g.isMuted, solo: g.isSolo })]));
  const [room] = settings.auxChannels;
  const wet = room?.bypass ? 0 : (room?.returnLevel ?? 1);
  const presets: StudioPresetSave[] = [];

  const spareBeats = (t: SourceTrack) => {
    const placed = new Set(t.regions.map((r) => r.sampleId));
    const found = t.patterns.flatMap(({ sampleId }) => {
      const midi = placed.has(sampleId) ? undefined : samples.midi.get(sampleId);
      return midi && midi.notes.length > 0 ? [notesOf(midi, true)] : [];
    });
    if (found.length > studioPatternNames.length) lost.patterns.add(t.name || "Unnamed track");
    return patternsOf(found, doc.beatsPerBar);
  };

  const track = (t: SourceTrack): StudioTrack => {
    const kit = kitSamples(t);
    const beats = t.patterns.some((p) => samples.midi.has(p.sampleId));
    const played = beats || t.regions.some((r) => samples.midi.has(r.sampleId)) || !!t.soundbank;
    const type = kit.length > 0 ? "sampler" : !played ? "audio" : beats || isDrums(t) ? "drums" : "instrument";
    const name = (t.name.trim() || "Track").slice(0, 200);
    const look = plain(`${t.soundbank} ${t.type}`);
    const effects: StudioTrack["effects"] = [];
    const automation: StudioTrack["automation"] = {};
    for (const effect of t.effects) {
      if (!effect.slug) continue;
      const made = matchEffect(effect, bpm, beat);
      if (made.fit === "none") lost.effects.add(words(effect.slug));
      if (made.fit === "plain") lost.swapped.add(words(effect.slug));
      if (made.silent) lost.echo.add(name);
      effects.push(...made.effects);
      Object.assign(automation, made.automation);
    }
    if (t.automation.volume.length > 0) automation.volume = ride(rounded(t.automation.volume), toDb);
    if (t.automation.pan.length > 0) automation.pan = ride(t.automation.pan, (v) => clamp(v, -1, 1));
    if (t.automation.fxMix.length > 0 && effects.length > 0) automation.blend = ride(t.automation.fxMix, (v) => clamp(v, 0, 1));
    const send = t.auxSends[0];
    if (send && send.automation.length > 0) automation.reverb = ride(send.automation, (v) => clamp(v * wet, 0, 1));
    if (t.autoPitch?.slug && !t.autoPitch.bypass && !tunes[plain(t.autoPitch.slug)]) lost.tune.add(name);
    if (type === "instrument" || type === "drums") lost.played.add(name);
    if (type === "sampler") lost.sampler.add(name);
    const label = (t.effectsData?.displayName ?? "").replace(/^\(Unsaved\)\s*/i, "").trim().slice(0, 80);
    const preset = effects.length > 0 && label !== "None" ? label : "";
    if (preset) presets.push(presetOf(preset, effects.slice(0, 24)));
    const made = newTrack(doc, type, {
      name,
      volume: toDb(t.volume),
      pan: clamp(t.pan, -1, 1),
      mute: t.isMuted,
      solo: t.isSolo,
      groupId: groups.get(t.trackGroupId)?.id ?? "",
      reverb: clamp((send?.sendLevel ?? 0) * wet, 0, 1),
      blend: clamp(t.fxMix, 0, 1),
      effects: effects.slice(0, 24),
      automation,
      presetName: preset,
      tune: type === "audio" ? readTune(t.autoPitch) : StudioTune.parse({}),
      regions: t.regions.flatMap((r) => region(r, t, type === "drums") ?? []),
    });
    const color = nearestColor(t.color);
    if (color) made.color = color;
    if (type === "instrument") made.instrument = instrumentWords.find(([word]) => word.test(look))?.[1] ?? museGrand;
    if (type === "drums") {
      made.instrument = kitWords.find(([word]) => word.test(look))?.[1] ?? "kit-boom";
      made.patterns = spareBeats(t);
    }
    if (type === "sampler") {
      made.samplerMode = kit.length === 1 ? "keys" : "pads";
      made.pads = Array.from({ length: 16 }, (_, i) => StudioPad.parse({ assetId: samples.audio.get(kit[i] ?? "") ?? null, name: samples.audio.has(kit[i] ?? "") ? `Pad ${i + 1}` : "" }));
    }
    return made;
  };

  for (const t of [...settings.tracks].sort((a, b) => a.order - b.order).slice(0, 100)) doc.tracks.push(track(t));
  doc.groups = [...groups.values()].filter((g) => doc.tracks.some((t) => t.groupId === g.id));
  Object.assign(doc.master, readMaster(settings));

  const notes = [
    lost.audio.size > 0 && `The file had no audio for some clips on: ${list(lost.audio)}.`,
    lost.effects.size > 0 && `Effects left out because Studio has nothing like them: ${list(lost.effects)}.`,
    lost.swapped.size > 0 && `Effects swapped for a similar one at its normal settings: ${list(lost.swapped)}.`,
    lost.echo.size > 0 && `An echo longer than 2 seconds made no sound in the original, so it is switched off on: ${list(lost.echo)}.`,
    lost.played.size > 0 && `Instruments and drums play the closest sounds Studio has, so check them on: ${list(lost.played)}.`,
    lost.sampler.size > 0 && `Sampler sounds are loaded in the order they were in the file, so check the pads on: ${list(lost.sampler)}.`,
    lost.tune.size > 0 && `Tuning uses the Classic style on: ${list(lost.tune)}.`,
    lost.pitch.size > 0 && `Hand drawn pitch edits did not come along on: ${list(lost.pitch)}.`,
    lost.patterns.size > 0 && `Only the first ${studioPatternNames.length} spare drum patterns were kept on: ${list(lost.patterns)}.`,
    settings.tracks.length > 100 && "Only the first 100 tracks were opened.",
  ].filter((line): line is string => !!line);
  const lyrics = lyricsOf(settings.lyrics).trim();
  doc.notes = [settings.description.trim(), lyrics, notes.length > 0 ? `About this import\n${notes.map((n) => `* ${n}`).join("\n")}` : ""].filter(Boolean).join("\n\n").slice(0, 50_000);
  const checked = StudioDoc.safeParse(tidyGroups(doc));
  if (!checked.success) throw new Error("That project file has something in it Studio can't use");
  return { title: source.name.trim().slice(0, 120) || "New Project", doc: checked.data, notes, presets };
}
