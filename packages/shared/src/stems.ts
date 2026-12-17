import { z } from "zod";
import { stemLabels, type StemTrack } from "./ace";

export const sepModels = {
  vocals: "bs-roformer-vocals-viperx1297-F16.gguf",
  karaoke: "bs-roformer-karaoke-becruily-F16.gguf",
  multi: "bs-roformer-sw6-jarredou-F16.gguf",
  dereverb: "bs-roformer-dereverb-anvuew-F16.gguf",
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

export const SeparateMode = z.enum(["auto", "split", "advanced"]);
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

export const restTrack = (target: string) => `${restPrefix}${target}`;
export const dryTrack = (part: string) => `${dryPrefix}${part}`;

export function stemLabel(track: string): string {
  if (track.startsWith(restPrefix)) return `Everything but ${stemLabel(track.slice(restPrefix.length))}`;
  if (track.startsWith(dryPrefix)) return `${stemLabel(track.slice(dryPrefix.length))} (Dry)`;
  return sepLabels[track as SepPart] ?? stemLabels[track as StemTrack] ?? (track || "Stem");
}

const vocalTracks = new Set(["vocals", "lead_vocal", "backing_vocals", "dry_vocals", "reverb"]);

export const isVocalStem = (track: string) => track.startsWith(dryPrefix) || ["vocals", "lead_vocal", "backing_vocals", "dry_vocals"].includes(track);

export function stemHasVocals(track: string) {
  if (track.startsWith(dryPrefix)) return true;
  return vocalTracks.has(track) || track.startsWith(restPrefix);
}

const stemOrder = ["lead_vocal", "vocals", "backing_vocals", "dry_vocals", "reverb", "instrumental", "drums", "bass", "guitar", "piano", "keyboard", "other"];

export function stemRank(track: string) {
  const base = track.replace(/^(rest|dry):/, "");
  const i = stemOrder.indexOf(base);
  return (i < 0 ? stemOrder.length : i) * 2 + (track.startsWith(restPrefix) ? 1 : 0);
}
