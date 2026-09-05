import { z } from "zod";

export const editKinds = ["reverse", "speed", "fade-in", "fade-out"] as const;
export const EditKind = z.enum(editKinds);
export type EditKind = z.infer<typeof EditKind>;

export const SongEditRequest = z.object({
  songId: z.string().min(1),
  kind: EditKind,
  speed: z.number().min(0.5).max(2).default(1),
  keepPitch: z.boolean().default(true),
  fadeSeconds: z.number().min(0.5).max(30).default(3),
});
export type SongEditRequest = z.infer<typeof SongEditRequest>;
export type SongEditRequestInput = z.input<typeof SongEditRequest>;

export const editLabels: Record<EditKind, string> = {
  reverse: "Reverse",
  speed: "Adjust Speed",
  "fade-in": "Fade In",
  "fade-out": "Fade Out",
};

export function editSuffix(edit: SongEditRequest) {
  if (edit.kind === "reverse") return "Reversed";
  if (edit.kind === "speed") return `${Number(edit.speed.toFixed(2))}x`;
  return edit.kind === "fade-in" ? "Fade in" : "Fade out";
}
