import { z } from "zod";
import { StudioEffect } from "./studio";
import type { StudioPerson } from "./studio-library";

export const studioPresetGroups = ["Lead Vocals", "Rap", "Backing and Adlibs", "Voice Effects", "Guitar", "Bass", "Keys and Synths", "Drums", "Rooms and Echoes", "Mixing", "Creative"] as const;
export type StudioPresetGroup = (typeof studioPresetGroups)[number];

const about = {
  name: z.string().trim().min(1).max(80),
  blurb: z.string().trim().max(80),
  group: z.enum(["", ...studioPresetGroups]),
  shared: z.boolean(),
};

export const StudioPresetSave = z.object({
  name: about.name,
  blurb: about.blurb.default(""),
  group: about.group.default(""),
  shared: about.shared.default(false),
  effects: z.array(StudioEffect.pick({ type: true, on: true, params: true, name: true, state: true })).min(1).max(24),
});
export type StudioPresetSave = z.infer<typeof StudioPresetSave>;
export type StudioPreset = StudioPresetSave & { id: string };

export const StudioPresetPatch = z.object(about).partial();
export type StudioPresetPatch = z.infer<typeof StudioPresetPatch>;

export type StudioSharedPreset = { id: string; name: string; blurb: string; group: StudioPresetSave["group"]; by: StudioPerson; effects: { type: string; name?: string }[] };
