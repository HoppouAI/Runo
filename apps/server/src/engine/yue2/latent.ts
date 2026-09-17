import { writeFile } from "node:fs/promises";
import { latentDuration, songVaePath } from "../../audio/files";
import type { PipelineDeps } from "../pipeline";

export async function encodeAceLatent(deps: PipelineDeps, items: { songId: string; wav: Buffer }[], signal: AbortSignal) {
  const ace = deps.engine;
  if (items.length === 0 || ace.status().state === "missing") return;
  if (!ace.isReady()) {
    await ace.start();
    if (!ace.isReady()) return;
  }
  ace.setBusy(true);
  try {
    for (const item of items) {
      if (signal.aborted) return;
      try {
        const id = await ace.client.submitVae({ audio: item.wav });
        const status = await ace.client.wait(id, { signal });
        if (status !== "done") continue;
        const { body } = await ace.client.resultRaw(id);
        await writeFile(songVaePath(item.songId), body);
        const song = deps.songs.update(item.songId, { hasLatent: true, duration: latentDuration(body.length) });
        if (song) deps.events.emit({ type: "song", song });
      } catch {
        continue;
      }
    }
  } finally {
    ace.setBusy(false);
  }
}
