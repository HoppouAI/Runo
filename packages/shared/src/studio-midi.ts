import { z } from "zod";

export const studioNoteFile = { path: "common/studio-dettato.gguf", label: "Note listener" };
export type StudioMidiSetup = { installed: boolean; engine: boolean };

export const StudioMidiMode = z.enum(["notes", "mix", "drums"]);
export type StudioMidiMode = z.infer<typeof StudioMidiMode>;

export const StudioMidiRequest = z.object({
  assetId: z.string().min(1).max(64),
  from: z.number().min(0).max(36000).default(0),
  seconds: z.number().min(0).max(36000).default(0),
  mode: StudioMidiMode,
});
export type StudioMidiRequest = z.input<typeof StudioMidiRequest>;

export type HeardNote = [start: number, end: number, pitch: number, velocity: number];
export type HeardTrack = { name: string; program: number; drums: boolean; notes: HeardNote[] };
export type StudioMidiState = { id: string; stage: "waiting" | "running" | "done" | "failed"; progress: number; error: string; tracks: HeardTrack[] };
