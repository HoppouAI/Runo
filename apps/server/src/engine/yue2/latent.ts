import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { latentEncodable, type Song } from "@runo/shared";
import { hasSongAudio, latentDuration, readLatent, songMasterPath, songMp3Path, songVaePath } from "../../audio/files";
import { toWav48k } from "../../audio/ffmpeg";
import type { AceClient } from "../client";
import type { PipelineDeps } from "../pipeline";

export type LatentDeps = Pick<PipelineDeps, "engine" | "songs" | "events">;

export class LatentError extends Error {}

export async function encodeAceLatent(deps: LatentDeps, items: { songId: string; wav: Buffer }[], signal: AbortSignal, strict = false) {
  const ace = deps.engine;
  if (items.length === 0) return;
  if (ace.status().state === "missing" && !ace.servers.usable("encode")) {
    if (strict) throw new LatentError("This needs the ACE-Step engine, install it under Settings to use this song here");
    return;
  }
  const encode = async (client: AceClient, wav: Buffer) => {
    const id = await client.submitVae({ audio: wav });
    const status = await client.wait(id, { signal });
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The song could not be encoded");
    return (await client.resultRaw(id)).body;
  };
  const here = async (wav: Buffer) => {
    if (ace.status().state === "missing") throw new Error("The engine is not installed");
    if (!ace.isReady()) await ace.start();
    if (!ace.isReady()) throw new Error("The engine is not running");
    ace.setBusy(true);
    try {
      return await encode(ace.client, wav);
    } finally {
      ace.setBusy(false);
    }
  };
  for (const item of items) {
    if (signal.aborted) return;
    try {
      const body = await ace.servers.use("encode", {}, (client) => encode(client, item.wav), () => here(item.wav));
      await writeFile(songVaePath(item.songId), body);
      const song = deps.songs.update(item.songId, { hasLatent: true, duration: latentDuration(body.length) });
      if (song) deps.events.emit({ type: "song", song });
    } catch (err) {
      if (strict) throw new LatentError(err instanceof Error && err.message ? err.message : "The song could not be encoded");
    }
  }
}

const pending = new Map<string, Promise<Buffer | null>>();

export function ensureLatent(deps: LatentDeps, song: Song): Promise<Buffer | null> {
  if (song.hasLatent) return readLatent(song.id);
  if (!latentEncodable(song)) return Promise.resolve(null);
  const running = pending.get(song.id);
  if (running) return running;
  const job = (async () => {
    const master = songMasterPath(song.id);
    const source = existsSync(master) ? master : hasSongAudio(song.id) ? songMp3Path(song.id) : null;
    if (!source) return null;
    await encodeAceLatent(deps, [{ songId: song.id, wav: await toWav48k(source) }], new AbortController().signal, true);
    return readLatent(song.id);
  })().finally(() => pending.delete(song.id));
  pending.set(song.id, job);
  return job;
}
