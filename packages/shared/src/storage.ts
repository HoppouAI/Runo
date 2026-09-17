import { z } from "zod";

export const StorageFolderKey = z.enum(["songs", "uploads", "voices", "wav", "peaks", "abc", "logs", "tmp", "models", "llama", "whisper", "adapters", "engine"]);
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
