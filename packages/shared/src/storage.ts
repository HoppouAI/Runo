import { z } from "zod";

export const StorageFolderKey = z.enum(["songs", "uploads", "voices", "voiceModels", "voiceTraining", "studio", "accounts", "wav", "peaks", "shareVideos", "abc", "stems", "logs", "tmp", "models", "llama", "whisper", "adapters", "engine"]);
export type StorageFolderKey = z.infer<typeof StorageFolderKey>;

export type StorageFolder = {
  key: StorageFolderKey;
  label: string;
  body: string;
  path: string;
  bytes: number;
  files: number;
  clearable: boolean;
};

export type StorageReport = {
  dataDir: string;
  modelsDir: string;
  totalBytes: number;
  folders: StorageFolder[];
};

export const ClearStorageRequest = z.object({ key: StorageFolderKey });
export type ClearStorageRequest = z.infer<typeof ClearStorageRequest>;

export const locationKeys = ["models", "songs", "adapters", "assist", "whisper"] as const;
export const LocationKey = z.enum(locationKeys);
export type LocationKey = z.infer<typeof LocationKey>;

export type StorageLocation = {
  key: LocationKey;
  label: string;
  body: string;
  path: string;
  defaultPath: string;
  custom: boolean;
  locked: boolean;
};

export type StorageDrive = { root: string; base: string; freeGb: number; totalGb: number };
export type StorageDrives = { drives: StorageDrive[] };

const locationPath = z.string().trim().max(400).optional();
export const LocationsPatch = z.object({ models: locationPath, songs: locationPath, adapters: locationPath, assist: locationPath, whisper: locationPath });
export type LocationsPatch = z.infer<typeof LocationsPatch>;
export type LocationsResult = { locations: StorageLocation[]; changed: LocationKey[]; moved: number };
