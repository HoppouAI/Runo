import type { StudioAsset } from "@runo/shared";
import { api } from "@/lib/api";
import { uploadChunked } from "@/lib/chunked-upload";
import { decode, downloadAsset, loadAsset, putAsset, setAssetReader } from "./assets";

export type LoadedAsset = { asset: StudioAsset; buffer: AudioBuffer };

const uploads = new Map<string, Promise<unknown>>();
setAssetReader(async (id) => {
  await uploads.get(id)?.catch(() => undefined);
  return downloadAsset(id);
});

export async function uploadAsset(file: Blob, name: string, onProgress?: (ratio: number) => void): Promise<LoadedAsset> {
  const buffer = await decode(await file.arrayBuffer()).catch(() => {
    throw new Error(`${name} could not be read as audio`);
  });
  const chunkId = await uploadChunked(file, name, (t) => onProgress?.(t.ratio));
  const asset = await api.post<StudioAsset>("/studio/assets", { chunkId, name });
  putAsset(asset.id, buffer);
  return { asset, buffer };
}

export function addRecording(buffer: AudioBuffer) {
  const id = crypto.randomUUID();
  putAsset(id, buffer);
  return id;
}

export function saveRecording(id: string, file: Blob, name: string) {
  const work = uploadChunked(file, name).then((chunkId) => api.post<StudioAsset>("/studio/assets", { chunkId, name, id }));
  uploads.set(id, work);
  return work.finally(() => uploads.delete(id));
}

export const stillSaving = () => uploads.size > 0;
export const assetSaved = (id: string) => uploads.get(id) ?? Promise.resolve();
export const allSaved = () => Promise.allSettled(uploads.values());

export async function songAsset(songId: string): Promise<LoadedAsset> {
  const asset = await api.post<StudioAsset>("/studio/assets/from-song", { songId });
  return { asset, buffer: await loadAsset(asset.id) };
}
