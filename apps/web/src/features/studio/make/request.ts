import { bpmLimits, keyRoots, type CreateRequestInput, type StudioDoc } from "@runo/shared";
import { minorish } from "../model";
import type { Draft, MakeKind } from "./make-store";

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

export const matches = (kind: MakeKind, draft: Draft, doc: StudioDoc) => draft.match ?? (kind === "song" && hasClips(doc));

export function lacking(kind: MakeKind, draft: Draft) {
  if (kind === "song" && draft.easy) return draft.idea.trim() ? "" : "Describe the song first";
  return draft.styles.trim() ? "" : "Add a style first";
}

type Extras = { doc: StudioDoc; workspaceId: string; sourceId: string | null; hears: boolean };

export function makeRequest(kind: MakeKind, draft: Draft, { doc, workspaceId, sourceId, hears }: Extras): CreateRequestInput {
  const cover = kind === "cover";
  const easy = !cover && draft.easy;
  const fit = matches(kind, draft, doc) ? projectFit(doc) : null;
  const remix = cover && draft.follow === "remix";
  return {
    modelTier: "flash",
    mode: easy ? "simple" : "advanced",
    description: easy ? draft.idea : "",
    styles: easy ? "" : draft.styles,
    lyrics: easy || draft.instrumental ? "" : draft.lyrics,
    instrumental: draft.instrumental,
    workspaceId,
    vocalGender: draft.instrumental ? "any" : draft.gender,
    weirdness: draft.weird,
    styleInfluence: draft.push,
    audioInfluence: cover && hears ? draft.hears : 0,
    duration: draft.duration,
    bpm: fit?.bpm ?? 0,
    keyscale: fit?.keyscale ?? "",
    timesignature: cover ? "" : (fit?.timesignature ?? ""),
    excludeStyles: draft.exclude,
    clips: draft.clips || undefined,
    seed: draft.seed,
    lora: draft.lora,
    ditLora: draft.ditLora,
    flash: {
      keepStyle: draft.keepStyle,
      melodyOnly: cover && draft.follow !== "free" && draft.melodyOnly,
      skipScore: cover && draft.follow === "free",
      remix,
      remixInfluence: draft.close,
      remixSinger: remix && hears && draft.singer,
    },
    audio: cover ? { source: { songId: sourceId, uploadId: null }, mode: "cover" } : null,
  };
}
