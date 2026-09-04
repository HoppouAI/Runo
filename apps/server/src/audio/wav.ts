import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { paths } from "../config";
import type { EngineSupervisor } from "../engine/supervisor";
import { readLatent } from "./files";

const pending = new Map<string, Promise<string>>();

export function songWavPath(id: string) {
  return resolve(paths.wavCache, `${id}.wav`);
}

export function hasSongWav(id: string) {
  return existsSync(songWavPath(id));
}

export function decodeSongWav(engine: EngineSupervisor, id: string): Promise<string> {
  const target = songWavPath(id);
  if (existsSync(target)) return Promise.resolve(target);
  const inflight = pending.get(id);
  if (inflight) return inflight;
  const task = runDecode(engine, id, target).finally(() => pending.delete(id));
  pending.set(id, task);
  return task;
}

async function runDecode(engine: EngineSupervisor, id: string, target: string) {
  if (!engine.isReady()) {
    await engine.start();
    if (!engine.isReady()) throw new Error(engine.status().message || "The engine is not running");
  }
  const latent = await readLatent(id);
  if (!latent) throw new Error("This song has no saved latents to decode");
  engine.setBusy(true);
  try {
    const client = engine.client;
    const jobId = await client.submitVae({ srcLatents: latent }, { output_format: "wav16" });
    const status = await client.wait(jobId);
    if (status !== "done") throw new Error("The engine could not decode this song");
    const { body } = await client.resultRaw(jobId);
    await mkdir(paths.wavCache, { recursive: true });
    await writeFile(target, body);
    return target;
  } finally {
    engine.setBusy(false);
  }
}
