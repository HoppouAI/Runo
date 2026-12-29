import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { config, paths } from "../config";
import { currentUserId, localUserId } from "./scope";

export type UserFolder = "songs" | "voices" | "uploads" | "studio" | "voiceModels" | "voiceTraining";

const made = new Set<string>();

export function usersRoot() {
  return resolve(config.dataDir, "users");
}

export function userDir(kind: UserFolder, uid = currentUserId()) {
  if (!/^[\w-]{1,64}$/.test(uid)) throw new Error("bad user id");
  const dir = uid === localUserId ? paths[kind] : resolve(usersRoot(), uid, kind);
  if (!made.has(dir)) {
    mkdirSync(dir, { recursive: true });
    made.add(dir);
  }
  return dir;
}
