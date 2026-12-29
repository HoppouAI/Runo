import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { voiceTrainLimits, type VoiceTrainClip } from "@runo/shared";
import { flacSeconds, toFlacFile } from "../audio/ffmpeg";
import { userDir } from "../auth/folders";
import { newId } from "../db/database";

export class TrainingProblem extends Error {}

export const clipPath = (id: string) => resolve(userDir("voiceTraining"), "clips", `${id}.flac`);

export async function addClip(path: string, name: string): Promise<VoiceTrainClip> {
  const id = newId();
  const dest = clipPath(id);
  mkdirSync(resolve(dest, ".."), { recursive: true });
  const limit = voiceTrainLimits.clipMinutes * 60;
  try {
    await toFlacFile(path, dest, limit + 5);
  } catch {
    await rm(dest, { force: true });
    throw new TrainingProblem("That file has no audio Runo can read");
  }
  const length = await flacSeconds(dest);
  if (length < 0.5 || length > limit + 1) {
    await rm(dest, { force: true });
    throw new TrainingProblem(length < 0.5 ? "That file is too short to train on" : `That file is longer than ${voiceTrainLimits.clipMinutes} minutes, cut it into parts first`);
  }
  return { id, name: name.replace(/\.[^.]+$/, "").slice(0, 160) || "Recording", seconds: Math.round(length * 10) / 10 };
}

export const removeClip = (id: string) => rm(clipPath(id), { force: true });
