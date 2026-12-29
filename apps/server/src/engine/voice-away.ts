import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { EngineError } from "./client";
import { askServer, type ServerAccess } from "./server-access";
import { convertProgress, type VoiceCall } from "./voice-client";

export type AwayCall = Pick<VoiceCall, "file" | "pitch" | "index" | "breath" | "protect" | "loudness" | "speaker" | "seed">;

export async function convertAway(to: ServerAccess, pcm: Buffer, call: AwayCall, signal: AbortSignal, onProgress: (done: number) => void) {
  const { file, ...knobs } = call;
  const voice = readFileSync(file);
  const id = createHash("sha256").update(voice).digest("hex");
  const { have } = (await (await askServer(to, "GET", `/voices/${id}`, null, signal)).json()) as { have: boolean };
  if (!have) await askServer(to, "PUT", `/voices/${id}`, voice, signal);
  const stop = convertProgress(() => askServer(to, "GET", "/voice/status", null, AbortSignal.timeout(5000)), onProgress);
  try {
    const query = new URLSearchParams({ voice: id, knobs: JSON.stringify(knobs) });
    const res = await askServer(to, "POST", `/voice/convert?${query}`, pcm, signal);
    const made = Buffer.from(await res.arrayBuffer());
    if (!made.length) throw new EngineError(`${to.name} sent nothing back`, 502);
    return made;
  } finally {
    stop();
  }
}
