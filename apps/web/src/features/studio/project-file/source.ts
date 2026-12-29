import { z } from "zod";

const number = (fallback: number) => z.number().catch(fallback);
const string = z.string().catch("");
const flag = z.boolean().catch(false);
const points = z.array(z.object({ position: z.number(), value: z.number() })).catch([]);

const Take = z.object({ sampleId: string, name: string, sampleOffset: z.number().nullable().catch(null), pitchTimeCorrection: z.unknown().optional() });

const Region = z.object({
  takeList: z.array(Take).catch([]),
  sampleId: string,
  name: string,
  startPosition: number(0),
  endPosition: number(0),
  sampleOffset: number(0),
  loopLength: number(0),
  fadeIn: number(0),
  fadeOut: number(0),
  gain: number(1),
  pitchShift: number(0),
  playbackRate: number(1),
  pitchTimeCorrection: z.unknown().optional(),
});
export type SourceRegion = z.infer<typeof Region>;

const Effect = z.object({ slug: string, bypass: flag, params: z.record(z.string(), z.unknown()).catch({}), automation: z.record(z.string(), points).catch({}) });

const Tune = z.object({
  bypass: z.boolean().catch(true),
  slug: string,
  responseTime: number(0.03),
  targetNotes: z.array(z.number().int().min(0).max(11)).catch([]),
  tonic: string,
  scale: string,
  mix: number(1),
  algorithm: string,
});
export type SourceTune = z.infer<typeof Tune>;

const Track = z.object({
  name: string,
  type: string,
  color: string,
  order: number(0),
  volume: number(1),
  pan: number(0),
  isMuted: flag,
  isSolo: flag,
  fxMix: number(1),
  soundbank: string,
  trackGroupId: string,
  effects: z.array(Effect).catch([]),
  effectsData: z.object({ displayName: string }).nullable().catch(null),
  autoPitch: Tune.nullable().catch(null),
  auxSends: z.array(z.object({ sendLevel: number(0), automation: points })).catch([]),
  automation: z.object({ volume: points, pan: points, fxMix: points }).catch({ volume: [], pan: [], fxMix: [] }),
  patterns: z.array(z.object({ sampleId: string })).catch([]),
  samplerKit: z
    .object({ sampleIds: z.array(z.string()).catch([]), kit: z.object({ layers: z.array(z.object({ sampleId: string })).catch([]) }).nullable().catch(null) })
    .nullable()
    .catch(null),
  regions: z.array(Region),
});
export type SourceTrack = z.infer<typeof Track>;

const Project = z.object({
  format: z.literal("bandlab-project"),
  version: number(1),
  name: string,
  settings: z.object({
    key: string,
    lyrics: z.unknown().optional(),
    volume: number(1),
    metronome: z.object({ bpm: z.number().positive(), signature: z.object({ notesCount: number(4), noteValue: number(4) }).catch({ notesCount: 4, noteValue: 4 }) }),
    mastering: z
      .object({ preset: string, intensity: number(50), inputGain: number(0), lowFreqGain: number(0), midFreqGain: number(0), highFreqGain: number(0), eqBypass: flag, bypass: flag })
      .nullable()
      .catch(null),
    description: string,
    auxChannels: z.array(z.object({ returnLevel: number(1), bypass: flag })).catch([]),
    trackGroups: z.array(z.object({ id: string, name: string, volume: number(1), isMuted: flag, isSolo: flag })).catch([]),
    tracks: z.array(Track),
  }),
});
export type SourceProject = z.infer<typeof Project>;

export function readSource(text: string): SourceProject {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That project file is damaged");
  }
  const kind = data as { format?: unknown; version?: unknown } | null;
  if (kind?.format !== "bandlab-project") throw new Error("That is not a project file Studio can open");
  if (typeof kind.version === "number" && kind.version > 1) throw new Error("That project file was made by a newer version of BandKit than Runo knows");
  const project = Project.safeParse(data);
  if (!project.success) throw new Error("That project file is damaged");
  return project.data;
}

export function sampleIds(project: SourceProject) {
  const ids = new Set<string>();
  for (const track of project.settings.tracks) {
    for (const region of track.regions) for (const { sampleId } of [region, ...region.takeList]) ids.add(sampleId);
    for (const pattern of track.patterns) ids.add(pattern.sampleId);
    for (const id of kitSamples(track)) ids.add(id);
  }
  ids.delete("");
  return [...ids];
}

export const kitSamples = (track: SourceTrack) => [...new Set([...(track.samplerKit?.kit?.layers ?? []).map((l) => l.sampleId), ...(track.samplerKit?.sampleIds ?? [])].filter(Boolean))];
