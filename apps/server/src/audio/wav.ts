import { existsSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isSeparatorName, type Song } from "@runo/shared";
import { paths } from "../config";
import type { EngineSupervisor } from "../engine/supervisor";
import type { AceClient } from "../engine/client";
import { hasSongAudio, readLatent, songMasterPath, songMp3Path, songSourcePath } from "./files";
import { toWavFile } from "./ffmpeg";

const pending = new Map<string, Promise<string>>();

export function songWavPath(id: string) {
  return resolve(paths.wavCache, `${id}.v2.wav`);
}

export function hasSongWav(id: string) {
  return existsSync(songWavPath(id));
}

const reencoded = (song: Song) => song.kind === "upload" || song.kind === "edit" || song.modelTier === "yue2" || song.modelTier === "flash" || isSeparatorName(song.modelName);

export function decodeSongWav(engine: EngineSupervisor, song: Song): Promise<string> {
  const target = songWavPath(song.id);
  if (existsSync(target)) return Promise.resolve(target);
  const inflight = pending.get(song.id);
  if (inflight) return inflight;
  const task = runDecode(engine, song, target).finally(() => pending.delete(song.id));
  pending.set(song.id, task);
  return task;
}

export function bestSongAudio(engine: EngineSupervisor, song: Song | null | undefined, id: string): Promise<string> {
  if (!song) return Promise.resolve(songSourcePath(id));
  return decodeSongWav(engine, song).catch(() => songSourcePath(id));
}

async function runDecode(engine: EngineSupervisor, song: Song, target: string) {
  await mkdir(paths.wavCache, { recursive: true });
  const master = songMasterPath(song.id);
  if (existsSync(master)) return convert(master, target);
  if (!song.hasLatent || reencoded(song)) {
    if (!hasSongAudio(song.id)) throw new Error("This song has no audio to export");
    return convert(songMp3Path(song.id), target);
  }
  const latent = await readLatent(song.id);
  if (!latent) throw new Error("This song has no saved latents to decode");
  const vae = songVae(song);
  const decode = async (client: AceClient) => {
    const body = (await decodeLatent(client, latent, vae)) ?? (vae ? await decodeLatent(client, latent, "") : null);
    if (!body) throw new Error("The engine could not decode this song");
    return body;
  };
  const body = await engine.servers.use("encode", { vae: vae || undefined }, decode, async () => {
    if (!engine.canEncode()) throw new Error("This song needs the ACE-Step decoder, add ACE-Step from Setup");
    if (!engine.isReady()) {
      await engine.start();
      if (!engine.isReady()) throw new Error(engine.status().message || "The engine is not running");
    }
    engine.setBusy(true);
    try {
      return await decode(engine.client);
    } finally {
      engine.setBusy(false);
    }
  });
  await writeFile(target, body);
  return target;
}

async function convert(input: string, target: string) {
  const tmp = `${target}.tmp`;
  try {
    await toWavFile(input, tmp);
    await rename(tmp, target);
    return target;
  } finally {
    await rm(tmp, { force: true });
  }
}

async function decodeLatent(client: AceClient, latent: Buffer, vae: string) {
  try {
    const jobId = await client.submitVae({ srcLatents: latent }, { output_format: "wav16", ...(vae ? { vae_model: vae } : {}) });
    if ((await client.wait(jobId)) !== "done") return null;
    return (await client.resultRaw(jobId)).body;
  } catch {
    return null;
  }
}

function songVae(song: Song) {
  try {
    const vae = (JSON.parse(song.requestJson) as { vae_model?: unknown }).vae_model;
    return typeof vae === "string" ? vae : "";
  } catch {
    return "";
  }
}
