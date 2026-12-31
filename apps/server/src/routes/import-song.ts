import type { Song } from "@runo/shared";
import { newId, nowIso } from "../db/database";

export function importSong(id: string, title: string, workspaceId: string, hidden = false): Song {
  return {
    ...(hidden ? { hidden } : {}),
    id,
    title,
    caption: "",
    lyrics: "",
    instrumental: false,
    kind: "upload",
    taskType: "text2music",
    status: "queued",
    error: "",
    parentId: null,
    track: "",
    workspaceId,
    voiceId: null,
    modelTier: null,
    modelName: "",
    duration: 0,
    bpm: 0,
    keyscale: "",
    timesignature: "",
    vocalLanguage: "",
    seed: -1,
    liked: false,
    disliked: false,
    playCount: 0,
    hasLatent: false,
    artSeed: id,
    createdAt: nowIso(),
    deletedAt: null,
    requestJson: "{}",
    jobId: null,
  };
}

export function newImportSong(title: string, workspaceId: string) {
  return importSong(newId(), title, workspaceId);
}
