import { bpmLimits, keyRoots, type CreateRequestInput, type StudioDoc } from "@runo/shared";
import { createBody } from "@/features/create/create-body";
import type { CreateState } from "@/features/create/create-store";
import { minorish } from "../model";
import type { MakeKind } from "./make-store";
import type { NoteScore } from "./note-score";

const meters = [2, 3, 4, 6];

export function projectFit(doc: StudioDoc) {
  let bpm = doc.bpm;
  while (bpm > bpmLimits.max) bpm /= 2;
  while (bpm < bpmLimits.min) bpm *= 2;
  return {
    bpm: Math.round(bpm),
    keyscale: doc.key === null ? "" : `${keyRoots[doc.key]} ${minorish(doc.scale) ? "minor" : "major"}`,
    timesignature: meters.includes(doc.beatsPerBar) ? String(doc.beatsPerBar) : "",
  };
}

export const hasClips = (doc: StudioDoc) => doc.tracks.some((t) => t.regions.length > 0);

export const matches = (kind: MakeKind, chosen: boolean | null, doc: StudioDoc) => chosen ?? (kind === "song" && hasClips(doc));

export function lacking(form: Pick<CreateState, "mode" | "description" | "styles">) {
  if (form.mode === "simple") return form.description.trim() ? "" : "Describe the song first";
  return form.styles.trim() ? "" : "Add a style first";
}

type Extras = { doc: StudioDoc; projectId: string; match: boolean; clips: number; voicePick: boolean; score?: NoteScore };

export function makeRequest(kind: MakeKind, form: CreateState, { doc, projectId, match, clips, voicePick, score }: Extras): CreateRequestInput {
  const body = createBody(form, { engine: "flash", audioMode: kind === "cover" ? "cover" : null, voicePick });
  const { timesignature, ...fit } = projectFit(doc);
  const sourceScore = kind === "cover" && score ? (form.instrumental ? score.played : score.sung) : "";
  return { ...body, flash: { ...body.flash, sourceScore }, modelTier: "flash", studioId: projectId, clips, ...(match ? { ...fit, timesignature: kind === "cover" ? "" : timesignature } : {}) };
}
