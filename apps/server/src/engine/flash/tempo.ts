import type { Song } from "@runo/shared";
import type { PipelineDeps } from "../pipeline";
import { readCachedAbc, transcribeSong } from "../yue2/abc";
import { claimYue2, transcribeDetail } from "../yue2/run";
import { ownScore } from "./mapping";
import { scoreBpm } from "./retune";

export function scoreTempo(abc: string) {
  const bpm = Math.round(scoreBpm(abc));
  return bpm >= 20 && bpm <= 300 ? bpm : 0;
}

export async function knownTempo(song: Song) {
  return scoreTempo(ownScore(song)) || scoreTempo((await readCachedAbc(song.id, "full"))?.abc ?? "");
}

export async function originalTempo(deps: PipelineDeps, jobId: string, song: Song, signal: AbortSignal) {
  const known = await knownTempo(song);
  if (known) return known;
  try {
    deps.progress.phase(jobId, "analyze", "Finding the tempo");
    await claimYue2(deps);
    const heard = await transcribeSong(deps.yue2.client, song.id, { mode: "full", signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Finding the tempo") });
    return scoreTempo(heard.abc);
  } catch (err) {
    if (signal.aborted) throw err;
    console.warn(`flash cover tempo skipped: ${err instanceof Error ? err.message : String(err)}`);
    return 0;
  }
}
