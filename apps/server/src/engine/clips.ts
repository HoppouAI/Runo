import type { QueuedJob } from "./pipeline";

const keepDropped = 1000;
const dropped = new Set<string>();

export const isDropped = (songId: string) => dropped.has(songId);

export function clipSignal(item: QueuedJob, songIds: string[], signal: AbortSignal) {
  const abort = new AbortController();
  (item.clipStops ??= []).push({ songIds, abort });
  if (songIds.every(isDropped)) abort.abort();
  return AbortSignal.any([signal, abort.signal]);
}

export function dropClip(item: QueuedJob, songId: string) {
  dropped.add(songId);
  for (const old of dropped) {
    if (dropped.size <= keepDropped) break;
    dropped.delete(old);
  }
  for (const stop of item.clipStops ?? []) if (stop.songIds.every(isDropped)) stop.abort.abort();
}

export function clipPlace(songIds: string[], songId: string) {
  const left = songIds.filter((id) => !isDropped(id));
  return { clip: left.indexOf(songId) + 1, clips: left.length };
}
