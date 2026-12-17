import { z } from "zod";

export const editKinds = ["crop", "reverse", "speed", "fade-in", "fade-out", "normalize", "master", "dehiss"] as const;

export const dehissLevels = [0.5, 1, 1.5, 2] as const;
export const EditKind = z.enum(editKinds);
export type EditKind = z.infer<typeof EditKind>;

export const masterPresets = ["balanced", "punchy", "bright", "warm"] as const;
export const masterStyles = [...masterPresets, "match"] as const;
export const MasterStyle = z.enum(masterStyles);
export type MasterStyle = z.infer<typeof MasterStyle>;
export type MasterPreset = (typeof masterPresets)[number];

export const masterIntensities = ["light", "normal", "heavy"] as const;
export const MasterIntensity = z.enum(masterIntensities);
export type MasterIntensity = z.infer<typeof MasterIntensity>;

export const masterStyleInfo: Record<MasterStyle, { label: string; hint: string }> = {
  balanced: { label: "Balanced", hint: "Even tone with a bit more air, evens out the quiet and loud parts" },
  punchy: { label: "Punchy", hint: "Deep sub bass and a bright top, the tightest and fullest" },
  bright: { label: "Bright", hint: "Crisp highs and clear vocals, keeps the most dynamics" },
  warm: { label: "Warm", hint: "Thicker mids, softer harsh frequencies and silky highs" },
  match: { label: "Match a Song", hint: "Copies the tone, loudness and width of a song you pick" },
};

export const masterIntensityInfo: Record<MasterIntensity, { label: string; hint: string }> = {
  light: { label: "Light", hint: "Subtle, keeps more of the original" },
  normal: { label: "Normal", hint: "The full preset" },
  heavy: { label: "Heavy", hint: "Pushed harder and louder" },
};

export const SongEditRequest = z.object({
  songId: z.string().min(1),
  kind: EditKind,
  speed: z.number().min(0.5).max(2).default(1),
  keepPitch: z.boolean().default(true),
  fadeSeconds: z.number().min(0.5).max(30).default(3),
  start: z.number().min(0).max(600).default(0),
  end: z.number().min(0).max(600).default(0),
  masterStyle: MasterStyle.default("balanced"),
  masterIntensity: MasterIntensity.default("normal"),
  referenceId: z.string().min(1).optional(),
  dehissStrength: z.number().min(0.25).max(2).default(1),
});
export type SongEditRequest = z.infer<typeof SongEditRequest>;
export type SongEditRequestInput = z.input<typeof SongEditRequest>;

export const MasterPreviewQuery = z.object({
  songId: z.string().min(1),
  style: z.union([MasterStyle, z.literal("original")]),
  intensity: MasterIntensity.default("normal"),
  referenceId: z.string().min(1).optional(),
});
export type MasterPreviewQuery = z.infer<typeof MasterPreviewQuery>;

export const cropMinSeconds = 1;

export const editLabels: Record<EditKind, string> = {
  crop: "Crop",
  reverse: "Reverse",
  speed: "Adjust Speed",
  "fade-in": "Fade In",
  "fade-out": "Fade Out",
  normalize: "Normalize Volume",
  master: "Master",
  dehiss: "Remove Hiss",
};

export function editSuffix(edit: SongEditRequest) {
  if (edit.kind === "crop") return "Cropped";
  if (edit.kind === "reverse") return "Reversed";
  if (edit.kind === "normalize") return "Normalized";
  if (edit.kind === "dehiss") return "Hiss Removed";
  if (edit.kind === "master") {
    if (edit.masterStyle === "match") return "Matched Master";
    const level = edit.masterIntensity === "normal" ? "" : `, ${masterIntensityInfo[edit.masterIntensity].label}`;
    return `${masterStyleInfo[edit.masterStyle].label} Master${level}`;
  }
  if (edit.kind === "speed") return `${Number(edit.speed.toFixed(2))}x`;
  return edit.kind === "fade-in" ? "Fade in" : "Fade out";
}
