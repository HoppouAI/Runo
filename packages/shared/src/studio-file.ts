import { z } from "zod";
import { fontInstrument, fontSound, museFont, museSound, StudioDoc } from "./studio";

export const studioFileExt = ".runo";
export const studioFileType = "application/x-runo-project";
export const studioFileFormat = "runo-project";
export const studioFileVersion = 1;

export const StudioFileAsset = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["audio", "soundfont"]),
  name: z.string().max(200).catch(""),
  file: z.string().min(1).max(300),
  bytes: z.number().int().min(0),
});
export type StudioFileAsset = z.infer<typeof StudioFileAsset>;

export const StudioFile = z.object({
  format: z.literal(studioFileFormat),
  version: z.number().int().min(1),
  title: z.string().max(200).catch(""),
  savedAt: z.string().max(40).catch(""),
  doc: StudioDoc,
  assets: z.array(StudioFileAsset).max(20_000).default([]),
});
export type StudioFile = z.infer<typeof StudioFile>;
export type StudioFileCheck = { name: string; bytes: number; missing: string[] };

export const studioFileName = (title: string) => `${title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "") || "Project"}${studioFileExt}`;

export function swapStudioAssets(doc: StudioDoc, ids: Map<string, string>): StudioDoc {
  const swap = (id: string | null) => (id && ids.get(id)) || null;
  const font = (instrument: string) => {
    const sound = fontSound(instrument);
    if (!sound || sound.id === museFont) return instrument;
    const id = ids.get(sound.id);
    return id ? fontInstrument(id, sound) : museSound(0);
  };
  return {
    ...doc,
    splits: [],
    tracks: doc.tracks.map((t) => ({
      ...t,
      instrument: font(t.instrument),
      pads: t.pads.map((p) => ({ ...p, assetId: swap(p.assetId) })),
      regions: t.regions.map((r) => {
        const takes = r.takes.flatMap((take) => (ids.has(take.assetId) ? [{ ...take, assetId: ids.get(take.assetId) as string }] : []));
        return { ...r, assetId: swap(r.assetId), takes, take: takes.some((take) => take.id === r.take) ? r.take : "" };
      }),
    })),
  };
}
