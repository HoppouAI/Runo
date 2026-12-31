import { z } from "zod";
import { stemLabels, type StemTrack } from "./ace";

export const sepModels = {
  vocals: "bs-roformer-vocals-viperx1297-F16.gguf",
  karaoke: "bs-roformer-karaoke-becruily-F16.gguf",
  multi: "bs-roformer-sw6-jarredou-F16.gguf",
  dereverb: "bs-roformer-dereverb-anvuew-F16.gguf",
  deecho: "uvr-de-echo-normal-F16.gguf",
  deeffect: "bs-roformer-deeffect-gilliaan-F16.gguf",
} as const;

export const fissionModels = {
  fissionSmall: "stem-fission-small",
  fissionLarge: "stem-fission-large",
  fissionDereverb: "stem-fission-dereverb",
} as const;
export type FissionModel = keyof typeof fissionModels;
export type SepModel = keyof typeof sepModels | FissionModel;

const fissionTypes = ["F16", "Q8_0", "Q4_0"];

export const isFission = (model: SepModel): model is FissionModel => model in fissionModels;

export function sepFiles(model: SepModel): string[] {
  return isFission(model) ? fissionTypes.map((t) => `${fissionModels[model]}-${t}.gguf`) : [sepModels[model]];
}

export const Separator = z.enum(["uvr", "fission"]);
export type Separator = z.infer<typeof Separator>;

export const fissionSizes = ["small", "large"] as const;
export const FissionSize = z.enum(fissionSizes);
export type FissionSize = z.infer<typeof FissionSize>;

export const fissionSizeInfo: Record<FissionSize, { model: FissionModel; label: string; description: string }> = {
  small: { model: "fissionSmall", label: "Small", description: "The quick one" },
  large: { model: "fissionLarge", label: "Large", description: "Cleaner stems, 7 to 10 times slower" },
};

export const stemPacks = ["small", "large", "uvr"] as const;
export const StemPack = z.enum(stemPacks);
export type StemPack = z.infer<typeof StemPack>;

export const stemPackInfo: Record<StemPack, { label: string; body: string }> = {
  small: { label: "Stem Fission Small", body: "Vocals, drums, bass and other. Quick enough to listen while it splits." },
  large: { label: "Stem Fission Large", body: "The same four stems, cleaner. Takes 7 to 10 times longer than Small." },
  uvr: { label: "UVR models", body: "The most parts: lead and backing vocals, guitar and piano on top of the usual four." },
};

export const fissionQualities = ["medium", "high", "highest"] as const;
export const FissionQuality = z.enum(fissionQualities);
export type FissionQuality = z.infer<typeof FissionQuality>;

export const fissionQualityInfo: Record<FissionQuality, { label: string; body: Record<FissionSize, string>; passes: number; overlap: number }> = {
  medium: { label: "Medium", body: { small: "Goes over the song once.", large: "Goes over the song once." }, passes: 1, overlap: 2 },
  high: { label: "High", body: { small: "", large: "Goes back over its own stems two more times to clean them up. Takes 3 times as long as Medium." }, passes: 3, overlap: 2 },
  highest: { label: "Highest", body: { small: "Goes over the song with twice the overlap. Takes twice as long as Medium.", large: "Like High, with twice the overlap. Takes 6 times as long as Medium." }, passes: 3, overlap: 4 },
};

export const sizeQualities: Record<FissionSize, readonly FissionQuality[]> = { small: ["medium", "highest"], large: fissionQualities };

export const SizeQualities = z.object({ small: z.enum(["medium", "highest"]).default("medium"), large: FissionQuality.default("medium") });
export type SizeQualities = z.infer<typeof SizeQualities>;

export const StemSettings = z.object({
  separator: Separator.default("fission"),
  size: FissionSize.default("small"),
  quality: SizeQualities.prefault({}),
  fast: z.boolean().default(false),
  stream: z.boolean().default(false),
  reverb: Separator.default("uvr"),
});
export type StemSettings = z.infer<typeof StemSettings>;

export const SplitModel = z.enum(["uvr", "stem_fission_small", "stem_fission_large"]).optional().describe("Leave it out for this server's own choice. uvr knows the most parts, Stem Fission has no guitar or piano stem and its full split is vocals, drums, bass and other");
export function splitModelChoice(model: z.infer<typeof SplitModel>): { separator?: Separator; size?: FissionSize } {
  if (!model) return {};
  return model === "uvr" ? { separator: "uvr" } : { separator: "fission", size: model === "stem_fission_large" ? "large" : "small" };
}

export const separatorNames: Record<Separator, string> = { uvr: "BS-RoFormer", fission: "Stem Fission" };

export const removeKinds = ["reverb", "echo", "both", "effects"] as const;
export const RemoveKind = z.enum(removeKinds);
export type RemoveKind = z.infer<typeof RemoveKind>;

export const removeInfo: Record<RemoveKind, { label: string; hint: string; kept: string; gone: string; busy: string }> = {
  reverb: { label: "Remove Reverb", hint: "The room around the voice", kept: "Dry", gone: "Reverb", busy: "Taking the reverb off" },
  echo: { label: "Remove Echo", hint: "Delays and repeats, the room stays", kept: "No Echo", gone: "Echo", busy: "Taking the echo off" },
  both: { label: "Remove Reverb and Echo", hint: "First the room, then the repeats", kept: "Dry", gone: "Reverb and Echo", busy: "Taking the reverb and echo off" },
  effects: { label: "Remove All Effects", hint: "Reverb, echo, widening and other effects in one go", kept: "No Effects", gone: "Effects", busy: "Taking the effects off" },
};

const removerNames: Partial<Record<RemoveKind, string>> = { echo: "UVR De-Echo", effects: "DeEffect" };
export const removerName = (kind: RemoveKind, separator: Separator) => removerNames[kind] ?? separatorNames[separator];
export const isSeparatorName = (name: string) => [...Object.values(separatorNames), ...Object.values(removerNames)].includes(name);

export const splitTargets = ["lead_vocal", "vocals", "backing_vocals", "drums", "bass", "guitar", "piano", "other", "reverb", "dry_vocals"] as const;
export const SplitTarget = z.enum(splitTargets);
export type SplitTarget = z.infer<typeof SplitTarget>;

export const sepParts = ["vocals", "lead_vocal", "backing_vocals", "instrumental", "drums", "bass", "guitar", "piano", "other"] as const;
export const SepPart = z.enum(sepParts);
export type SepPart = z.infer<typeof SepPart>;

export const autoParts: Record<Separator, SepPart[]> = {
  uvr: ["lead_vocal", "backing_vocals", "drums", "bass", "guitar", "piano", "other"],
  fission: ["vocals", "drums", "bass", "other"],
};

const fissionLacks: string[] = ["guitar", "piano"];
export const targetsFor = (separator: Separator) => splitTargets.filter((t) => separator === "uvr" || !fissionLacks.includes(t));
export const partsFor = (separator: Separator) => sepParts.filter((p) => separator === "uvr" || !fissionLacks.includes(p));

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
  other: "Whatever the other stems leave behind",
  reverb: "Only the room and echo on the vocals, the rest is the song with dry vocals",
  dry_vocals: "Vocals with the reverb and echo taken off",
};

export const SeparateMode = z.enum(["auto", "split", "advanced", "dereverb"]);
export type SeparateMode = z.infer<typeof SeparateMode>;

export const SeparateRequest = z.object({
  mode: SeparateMode,
  target: SplitTarget.default("lead_vocal"),
  parts: z.array(SepPart).max(sepParts.length).default([]),
  dry: z.boolean().default(false),
  remove: RemoveKind.default("reverb"),
  separator: Separator.optional(),
  size: FissionSize.optional(),
});
export type SeparateRequest = z.infer<typeof SeparateRequest>;
export type SeparateChoice = SeparateRequest & { separator: Separator; size: FissionSize };

export function separateProblem(req: SeparateRequest) {
  if (req.mode === "advanced" && req.parts.length === 0) return "Pick at least one part to extract";
  const asked: string[] = req.mode === "split" ? [req.target] : req.mode === "advanced" ? req.parts : [];
  const lacks = req.separator === "fission" ? asked.find((p) => fissionLacks.includes(p)) : undefined;
  return lacks ? `Stem Fission has no ${lacks} stem, use the UVR models for that one` : "";
}

const restPrefix = "rest:";
const dryPrefix = "dry:";
const keptPrefix: Record<RemoveKind, string> = { reverb: dryPrefix, echo: "noecho:", both: dryPrefix, effects: "nofx:" };
const gonePrefix: Record<RemoveKind, string> = { reverb: "reverb:", echo: "echo:", both: "wet:", effects: "fx:" };

export const restTrack = (target: string) => `${restPrefix}${target}`;
export const dryTrack = (part: string) => `${dryPrefix}${part}`;

export function stemLabel(track: string): string {
  if (track.startsWith(restPrefix)) return `Everything but ${stemLabel(track.slice(restPrefix.length))}`;
  for (const kind of removeKinds) {
    if (track.startsWith(keptPrefix[kind])) return `${stemLabel(track.slice(keptPrefix[kind].length))} (${removeInfo[kind].kept})`;
    if (track.startsWith(gonePrefix[kind])) return `${stemLabel(track.slice(gonePrefix[kind].length))} (${removeInfo[kind].gone})`;
  }
  return sepLabels[track as SepPart] ?? stemLabels[track as StemTrack] ?? (track || "Stem");
}

const vocalTracks = new Set(["vocals", "lead_vocal", "backing_vocals", "dry_vocals", "reverb"]);

const without = (track: string, prefixes: string[]) => track.slice(prefixes.find((p) => track.startsWith(p))?.length ?? 0);
const wetTrack = (track: string) => without(track, Object.values(keptPrefix));
const partOf = (track: string) => without(wetTrack(track), Object.values(gonePrefix));

export const keptTrack = (kind: RemoveKind, track: string) => `${keptPrefix[kind]}${partOf(track)}`;
export const goneTrack = (kind: RemoveKind, track: string) => `${gonePrefix[kind]}${partOf(track)}`;

const removesFrom: Record<RemoveKind, string[]> = { reverb: ["", "noecho:"], echo: ["", dryPrefix], both: [""], effects: ["", dryPrefix, "noecho:"] };

export function canRemove(song: { kind: string; track?: string | null }, kind: RemoveKind) {
  const track = song.track ?? "";
  if (song.kind !== "stem" || track === "reverb") return false;
  const done = track === "dry_vocals" ? dryPrefix : track.slice(0, track.length - partOf(track).length);
  return removesFrom[kind].includes(done);
}

export const isVocalStem = (track: string) => ["vocals", "lead_vocal", "backing_vocals", "dry_vocals"].includes(wetTrack(track));

export const isWholeVocal = (track: string) => ["vocals", "dry_vocals"].includes(wetTrack(track));

export function stemHasVocals(named: string) {
  const track = partOf(named);
  return vocalTracks.has(track) || track.startsWith(restPrefix);
}

const stemOrder = ["lead_vocal", "vocals", "backing_vocals", "dry_vocals", "reverb", "instrumental", "drums", "bass", "guitar", "piano", "keyboard", "other"];

export function stemRank(track: string) {
  const wet = partOf(track);
  const i = stemOrder.indexOf(wet.replace(restPrefix, ""));
  return (i < 0 ? stemOrder.length : i) * 2 + (wet.startsWith(restPrefix) ? 1 : 0);
}
