import { existsSync, statSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { paths } from "../config";
import { userDir } from "../auth/folders";
import { removeShareVideos } from "./share-video";

export const latentFrameBytes = 64 * 4;
export const latentHz = 25;

export function songMp3Path(id: string) {
  return resolve(userDir("songs"), `${id}.mp3`);
}

export function songVaePath(id: string) {
  return resolve(userDir("songs"), `${id}.vae`);
}

export function songYue2LatentPath(id: string) {
  return resolve(userDir("songs"), `${id}.yue2.vae`);
}

export function songMasterPath(id: string) {
  return resolve(userDir("songs"), `${id}.flac`);
}

export function songSourcePath(id: string) {
  return existsSync(songMasterPath(id)) ? songMasterPath(id) : songMp3Path(id);
}

export function hasSongAudio(id: string) {
  return existsSync(songMp3Path(id));
}

export function songAudioSize(id: string) {
  return statSync(songMp3Path(id)).size;
}

export function latentDuration(bytes: number) {
  return Math.round((bytes / latentFrameBytes / latentHz) * 100) / 100;
}

export async function writeSongFiles(id: string, audio: Buffer, latent: Buffer | null) {
  await writeFile(songMp3Path(id), audio);
  if (latent) await writeFile(songVaePath(id), latent);
}

export async function readLatent(id: string) {
  const file = songVaePath(id);
  if (!existsSync(file)) return null;
  return readFile(file);
}

export function voiceRefPath(id: string) {
  return resolve(userDir("voices"), `${id}.vae`);
}

export async function readVoiceRef(id: string) {
  const file = voiceRefPath(id);
  if (!existsSync(file)) return null;
  return readFile(file);
}

export async function removeVoiceRef(id: string) {
  await rm(voiceRefPath(id), { force: true });
}

export async function removeSongFiles(id: string) {
  await rm(songMp3Path(id), { force: true });
  await rm(songVaePath(id), { force: true });
  await rm(songMasterPath(id), { force: true });
  await rm(resolve(paths.wavCache, `${id}.v2.wav`), { force: true });
  await rm(songYue2LatentPath(id), { force: true });
  await rm(resolve(paths.wavCache, `${id}.wav`), { force: true });
  await rm(resolve(paths.peaksCache, `${id}.json`), { force: true });
  await rm(resolve(paths.peaksCache, `${id}.fine.json`), { force: true });
  await Promise.all(["", ".melody", ".full", ".tokens", ".grid"].map((mode) => rm(resolve(paths.abcCache, `${id}${mode}.json`), { force: true })));
  await rm(resolve(paths.lyricsCache, `${id}.json`), { force: true });
  void removeShareVideos(id);
}
