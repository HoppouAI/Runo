import type { AceRequestInput } from "@runo/shared";
import { EngineError, type AceClient, type AudioParts } from "./client";
import type { TrackResult } from "./multipart";
import type { ProgressTracker } from "./progress";

export async function synthBatch(client: AceClient, progress: ProgressTracker, jobId: string, requests: AceRequestInput[], signal: AbortSignal): Promise<TrackResult[] | null> {
  let id: string;
  try {
    id = await client.submitSynth(requests);
  } catch (err) {
    if (err instanceof EngineError && err.status === 400) return null;
    throw err;
  }
  const status = await client.wait(id, { signal, onProgress: (s) => progress.engine(jobId, s) });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The sound model failed, check the engine logs");
  return client.resultTracks(id);
}

export async function synthOne(client: AceClient, progress: ProgressTracker, jobId: string, request: AceRequestInput, parts: AudioParts | null, signal: AbortSignal): Promise<[TrackResult | undefined, number[]]> {
  const id = parts ? await client.submitSynth(request, parts) : await client.submitSynth(request);
  let seeds: number[] = [];
  const status = await client.wait(id, {
    signal,
    onProgress: (s) => {
      if (s.seeds?.length) seeds = s.seeds;
      progress.engine(jobId, s);
    },
  });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The sound model failed, check the engine logs");
  const [track] = await client.resultTracks(id);
  return [track, seeds];
}
