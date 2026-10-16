import { z } from "zod";
import { stemLabels, type StemTrack } from "./ace";

export const sepModels = {
  vocals: "bs-roformer-vocals-viperx1297-F16.gguf",
  karaoke: "bs-roformer-karaoke-becruily-F16.gguf",
  multi: "bs-roformer-sw6-jarredou-F16.gguf",
  dereverb: "bs-roformer-dereverb-anvuew-F16.gguf",
  mega: "bs-roformer-mega53-mvsep-F16.gguf",
} as const;
export type SepModel = keyof typeof sepModels;

export const splitTargets = ["lead_vocal", "vocals", "backing_vocals", "drums", "bass", "guitar", "piano", "other", "reverb", "dry_vocals"] as const;
export const SplitTarget = z.enum(splitTargets);
export type SplitTarget = z.infer<typeof SplitTarget>;

export const sepParts = ["vocals", "lead_vocal", "backing_vocals", "instrumental", "drums", "bass", "guitar", "piano", "other"] as const;
export const SepPart = z.enum(sepParts);
export type SepPart = z.infer<typeof SepPart>;

export const autoParts: SepPart[] = ["lead_vocal", "backing_vocals", "drums", "bass", "guitar", "piano", "other"];

export const sepLabels: Record<SplitTarget | SepPart, string> = {
  lead_vocal: "Lead Vocal",
  vocals: "Vocals",
  backing_vocals: "Backing Vocals",
  instrumental: "Instrumental",
  drums: "Drums",
  bass: "Bass",
  guitar: "Guitar",
  piano: "Piano",
  other: "Other",
  reverb: "Vocal Reverb",
  dry_vocals: "Dry Vocals",
};

export const splitHints: Record<SplitTarget, string> = {
  lead_vocal: "The main singer, harmonies and ad libs stay in the rest",
  vocals: "Every voice in the song",
  backing_vocals: "Harmonies, doubles and ad libs behind the main singer",
  drums: "Kit and percussion",
  bass: "Bass guitar, synth bass and 808s",
  guitar: "Acoustic and electric guitars",
  piano: "Piano and keys",
  other: "Everything that is not vocals, drums, bass, guitar or piano",
  reverb: "Only the room and echo on the vocals, the rest is the song with dry vocals",
  dry_vocals: "Vocals with the reverb and echo taken off",
};

export const megaStems = ["lead-vocal", "vocal", "back-vocal", "drums", "kick", "snare", "hh", "toms", "percussion", "congas", "tambourine", "triangle", "timpani", "bass", "double-bass", "guitar", "electric-guitar", "acoustic-guitar", "piano", "digital-piano", "keys", "organ", "synth", "harpsichord", "strings", "bowed_strings", "violin", "viola", "cello", "harp", "brass", "trumpet", "trombone", "french-horn", "tuba", "woodwind", "wind", "saxophone", "flute", "clarinet", "oboe", "bassoon", "banjo", "mandolin", "ukulele", "dobro", "sitar", "accordion", "harmonica", "marimba", "glockenspiel", "bells", "wind-chimes"] as const;
export type MegaStem = (typeof megaStems)[number];

export const megaLabels: Record<MegaStem, string> = { "lead-vocal": "Lead Vocal", vocal: "Vocals", "back-vocal": "Backing Vocals", drums: "Drums", kick: "Kick", snare: "Snare", hh: "Hi-Hat", toms: "Toms", percussion: "Percussion", congas: "Congas", tambourine: "Tambourine", triangle: "Triangle", timpani: "Timpani", bass: "Bass", "double-bass": "Double Bass", guitar: "Guitar", "electric-guitar": "Electric Guitar", "acoustic-guitar": "Acoustic Guitar", piano: "Piano", "digital-piano": "Digital Piano", keys: "Keys", organ: "Organ", synth: "Synth", harpsichord: "Harpsichord", strings: "Strings", "bowed_strings": "Bowed Strings", violin: "Violin", viola: "Viola", cello: "Cello", harp: "Harp", brass: "Brass", trumpet: "Trumpet", trombone: "Trombone", "french-horn": "French Horn", tuba: "Tuba", woodwind: "Woodwind", wind: "Winds", saxophone: "Saxophone", flute: "Flute", clarinet: "Clarinet", oboe: "Oboe", bassoon: "Bassoon", banjo: "Banjo", mandolin: "Mandolin", ukulele: "Ukulele", dobro: "Dobro", sitar: "Sitar", accordion: "Accordion", harmonica: "Harmonica", marimba: "Marimba", glockenspiel: "Glockenspiel", bells: "Bells", "wind-chimes": "Wind Chimes" };

export const megaSilentPeak = 0.03;

export const SeparateMode = z.enum(["auto", "split", "advanced", "mega"]);
export type SeparateMode = z.infer<typeof SeparateMode>;

export const SeparateRequest = z.object({
  mode: SeparateMode,
  target: SplitTarget.default("lead_vocal"),
  parts: z.array(SepPart).max(sepParts.length).default([]),
  dry: z.boolean().default(false),
});
export type SeparateRequest = z.infer<typeof SeparateRequest>;

const restPrefix = "rest:";
const dryPrefix = "dry:";
const megaPrefix = "mega:";

export const megaTrack = (stem: MegaStem) => `${megaPrefix}${stem}`;

export const restTrack = (target: string) => `${restPrefix}${target}`;
export const dryTrack = (part: string) => `${dryPrefix}${part}`;

export function stemLabel(track: string): string {
  if (track.startsWith(restPrefix)) return `Everything but ${stemLabel(track.slice(restPrefix.length))}`;
  if (track.startsWith(dryPrefix)) return `${stemLabel(track.slice(dryPrefix.length))} (Dry)`;
  if (track.startsWith(megaPrefix)) return megaLabels[track.slice(megaPrefix.length) as MegaStem] ?? track.slice(megaPrefix.length);
  return sepLabels[track as SepPart] ?? stemLabels[track as StemTrack] ?? (track || "Stem");
}

const vocalTracks = new Set(["vocals", "lead_vocal", "backing_vocals", "dry_vocals", "reverb"]);

const megaVocals = new Set(["mega:lead-vocal", "mega:vocal", "mega:back-vocal"]);

export const isVocalStem = (track: string) => track.startsWith(dryPrefix) || megaVocals.has(track) || ["vocals", "lead_vocal", "backing_vocals", "dry_vocals"].includes(track);

export function stemHasVocals(track: string) {
  if (track.startsWith(dryPrefix)) return true;
  return vocalTracks.has(track) || megaVocals.has(track) || track.startsWith(restPrefix);
}

const stemOrder = ["lead_vocal", "vocals", "backing_vocals", "dry_vocals", "reverb", "instrumental", "drums", "bass", "guitar", "piano", "keyboard", "other"];

export function stemRank(track: string) {
  if (track.startsWith(megaPrefix)) return (stemOrder.length + 1 + megaStems.indexOf(track.slice(megaPrefix.length) as MegaStem)) * 2;
  const base = track.replace(/^(rest|dry):/, "");
  const i = stemOrder.indexOf(base);
  return (i < 0 ? stemOrder.length : i) * 2 + (track.startsWith(restPrefix) ? 1 : 0);
}
