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

export async function readFile(file: Blob, name: string) {
  return decode(await file.arrayBuffer()).catch(() => {
    throw new Error(`${name} could not be read as audio`);
  });
}

export async function uploadAsset(file: Blob, name: string): Promise<LoadedAsset> {
  const buffer = await readFile(file, name);
  const chunkId = await uploadChunked(file, name);
  const asset = await api.post<StudioAsset>("/studio/assets", { chunkId, name });
  putAsset(asset.id, buffer);
  return { asset, buffer };
}

export function addRecording(buffer: AudioBuffer) {
  const id = crypto.randomUUID();
  putAsset(id, buffer);
  return id;
}

function keepSaving(id: string, work: Promise<StudioAsset>) {
  uploads.set(id, work);
  return work.finally(() => uploads.delete(id));
}

async function send(id: string, file: Blob, name: string, onProgress?: (ratio: number) => void) {
  const chunkId = await uploadChunked(file, name, (t) => onProgress?.(t.ratio));
  return api.post<StudioAsset>("/studio/assets", { chunkId, name, id });
}

export const saveRecording = (id: string, file: Blob, name: string) => keepSaving(id, send(id, file, name));

let line: Promise<unknown> = Promise.resolve();

export function saveInLine(id: string, file: Blob, name: string, onProgress: (ratio: number) => void) {
  const work = line.then(() => send(id, file, name, onProgress));
  line = work.catch(() => undefined);
  return keepSaving(id, work);
}

export const stillSaving = () => uploads.size > 0;
export const assetSaved = (id: string) => uploads.get(id) ?? Promise.resolve();
export const allSaved = () => Promise.allSettled(uploads.values());

export async function songAsset(songId: string) {
  const asset = await api.post<StudioAsset>("/studio/assets/from-song", { songId });
  loadAsset(asset.id).catch(() => undefined);
  return asset;
}

export const songSeconds = async (song: { duration?: number }, assetId: string) => song.duration || (await loadAsset(assetId)).duration;
