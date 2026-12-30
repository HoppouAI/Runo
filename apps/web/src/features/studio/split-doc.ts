import type { StudioDoc, StudioSplit, StudioSplitStart } from "@runo/shared";
import { newTrack, uid } from "./model";
import { finishSong, type MadeSong } from "./song-tracks";

export const maxTracks = 100;
export type Ending = { landed: boolean; ready: Set<string>; made?: MadeSong };

export const uses = (doc: StudioDoc, ids: string[]) => doc.tracks.some((t) => t.regions.some((r) => r.assetId && ids.includes(r.assetId)));

export function withStems(doc: StudioDoc, regionIds: string[], { jobId, stems }: StudioSplitStart, mute: boolean): StudioDoc {
  const at = doc.tracks.findIndex((t) => t.regions.some((r) => regionIds.includes(r.id)));
  const source = doc.tracks[at];
  if (!source) return doc;
  const clips = source.regions.filter((r) => regionIds.includes(r.id));
  const tracks = [...doc.tracks];
  for (const [i, stem] of stems.slice(0, maxTracks - doc.tracks.length).entries()) {
    const regions = clips.map((r) => ({ ...r, id: uid(), name: `${r.name} (${stem.label})`.slice(0, 200), assetId: stem.assetId, sung: null, takes: [], take: "" }));
    tracks.splice(at + 1 + i, 0, newTrack({ ...doc, tracks }, "audio", { name: stem.label, volume: source.volume, pan: source.pan, solo: source.solo, groupId: source.groupId, regions }));
  }
  const split: StudioSplit = { jobId, kind: "split", muteTrack: mute ? source.id : "", muted: false, assets: stems.map((s) => s.assetId), song: null };
  return { ...doc, tracks, splits: [...doc.splits, split] };
}

export function muteEarly(doc: StudioDoc, jobId: string): StudioDoc {
  const split = doc.splits.find((s) => s.jobId === jobId);
  if (!split?.muteTrack || split.muted) return doc;
  const tracks = doc.tracks.map((t) => (t.id === split.muteTrack ? { ...t, mute: true, solo: false } : t));
  return { ...doc, tracks, splits: doc.splits.map((s) => (s === split ? { ...s, muted: true } : s)) };
}

export function settleSplit(old: StudioDoc, jobId: string, { landed, ready, made }: Ending): StudioDoc {
  const doc = made ? finishSong(old, jobId, made) : old;
  const split = doc.splits.find((s) => s.jobId === jobId);
  if (!split) return doc;
  const lost = split.assets.filter((id) => !ready.has(id));
  const kept = landed && uses(doc, [...ready]);
  const change = split.muted === kept ? null : kept ? { mute: true, solo: false } : { mute: false };
  const tracks = doc.tracks.flatMap((t) => {
    const track = change && t.id === split.muteTrack ? { ...t, ...change } : t;
    const regions = track.regions.filter((r) => !r.assetId || !lost.includes(r.assetId));
    if (regions.length === track.regions.length) return [track];
    return regions.length > 0 ? [{ ...track, regions }] : [];
  });
  return { ...doc, tracks, splits: doc.splits.filter((s) => s.jobId !== jobId) };
}
