import { writeFile } from "node:fs/promises";
import { latentDuration, songVaePath } from "../../audio/files";
import type { AceClient } from "../client";
import type { PipelineDeps } from "../pipeline";

export async function encodeAceLatent(deps: PipelineDeps, items: { songId: string; wav: Buffer }[], signal: AbortSignal) {
  const ace = deps.engine;
  if (items.length === 0 || (ace.status().state === "missing" && !ace.servers.usable("encode"))) return;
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
    } catch {
      continue;
    }
  }
}
