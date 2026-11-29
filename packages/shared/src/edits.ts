import { z } from "zod";

export const editKinds = ["crop", "reverse", "speed", "fade-in", "fade-out", "normalize", "master"] as const;
export const EditKind = z.enum(editKinds);
export type EditKind = z.infer<typeof EditKind>;

export const masterStyles = ["balanced", "warm", "bright", "punchy"] as const;
export const MasterStyle = z.enum(masterStyles);
export type MasterStyle = z.infer<typeof MasterStyle>;

export const masterIntensities = ["light", "medium", "strong"] as const;
export const MasterIntensity = z.enum(masterIntensities);
export type MasterIntensity = z.infer<typeof MasterIntensity>;

export const masterStyleInfo: Record<MasterStyle, { label: string; hint: string }> = {
  balanced: { label: "Balanced", hint: "Even and clean, works on most songs" },
  warm: { label: "Warm", hint: "Fuller low end, softer highs" },
  bright: { label: "Bright", hint: "Clearer vocals and more air on top" },
  punchy: { label: "Punchy", hint: "Tighter drums and a heavier low end" },
};

export const masterIntensityInfo: Record<MasterIntensity, { label: string; hint: string }> = {
  light: { label: "Light", hint: "Streaming volume, keeps the most dynamics" },
  medium: { label: "Medium", hint: "Louder, like most released songs" },
  strong: { label: "Strong", hint: "As loud as it gets, squashes the peaks" },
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
  masterIntensity: MasterIntensity.default("medium"),
});
export type SongEditRequest = z.infer<typeof SongEditRequest>;
export type SongEditRequestInput = z.input<typeof SongEditRequest>;

export const cropMinSeconds = 1;

export const editLabels: Record<EditKind, string> = {
  crop: "Crop",
  reverse: "Reverse",
  speed: "Adjust Speed",
  "fade-in": "Fade In",
  "fade-out": "Fade Out",
  normalize: "Normalize Volume",
  master: "Master",
};

export function editSuffix(edit: SongEditRequest) {
  if (edit.kind === "crop") return "Cropped";
  if (edit.kind === "reverse") return "Reversed";
  if (edit.kind === "normalize") return "Normalized";
  if (edit.kind === "master") return `${masterStyleInfo[edit.masterStyle].label} Master`;
  if (edit.kind === "speed") return `${Number(edit.speed.toFixed(2))}x`;
  return edit.kind === "fade-in" ? "Fade in" : "Fade out";
}
