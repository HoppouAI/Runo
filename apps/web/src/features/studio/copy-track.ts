import type { StudioDoc, StudioSplit, StudioTrack } from "@runo/shared";
import { remapKnobs } from "./engine/automation";
import { clamp, labeled, uid } from "./model";

export function copyTrack(track: StudioTrack, name?: string): StudioTrack {
  const ids = new Map(track.effects.map((e) => [e.id, uid()]));
  return { ...track, id: uid(), name: name ?? track.name, effects: track.effects.map((e) => ({ ...e, id: ids.get(e.id) ?? uid() })), automation: remapKnobs(track, ids), regions: track.regions.map((r) => ({ ...r, id: uid() })) };
}

export type TrackCopies = { jobId: string; kind: StudioSplit["kind"]; trackId: string; regionIds: string[]; copies: { label: string; assets: Map<string, string> }[]; pitch: number; mute: boolean };

export function withCopies(doc: StudioDoc, { jobId, kind, trackId, regionIds, copies, pitch, mute }: TrackCopies): StudioDoc {
  const at = doc.tracks.findIndex((t) => t.id === trackId);
  const source = doc.tracks[at];
  if (!source) return doc;
  const made = copies.flatMap(({ label, assets }) => {
    const regions = source.regions.flatMap((r) => {
      const assetId = r.assetId && regionIds.includes(r.id) ? assets.get(r.assetId) : undefined;
      return assetId ? [{ ...r, name: labeled(r.name, label), assetId, sung: r.sung?.map((n) => ({ ...n, pitch: clamp(n.pitch + pitch, 0, 140) })) ?? null, takes: [], take: "" }] : [];
    });
    return regions.length > 0 ? [{ ...copyTrack({ ...source, regions }, labeled(source.name, label)), mute: false }] : [];
  });
  if (made.length === 0) return doc;
  const tracks = [...doc.tracks];
  tracks.splice(at, 0, ...made);
  const split: StudioSplit = { jobId, kind, muteTrack: mute ? source.id : "", muted: false, assets: copies.flatMap((c) => [...c.assets.values()]), song: null };
  return { ...doc, tracks, splits: [...doc.splits, split] };
}
