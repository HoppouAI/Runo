import type { StudioDoc, StudioSplit, StudioTrack } from "@runo/shared";
import { remapKnobs } from "./engine/automation";
import { clamp, uid } from "./model";

export function copyTrack(track: StudioTrack, name?: string): StudioTrack {
  const ids = new Map(track.effects.map((e) => [e.id, uid()]));
  return { ...track, id: uid(), name: name ?? track.name, effects: track.effects.map((e) => ({ ...e, id: ids.get(e.id) ?? uid() })), automation: remapKnobs(track, ids), regions: track.regions.map((r) => ({ ...r, id: uid() })) };
}

export type VoiceTrack = { jobId: string; trackId: string; regionIds: string[]; assets: Map<string, string>; name: string; pitch: number; mute: boolean };

export function withVoice(doc: StudioDoc, { jobId, trackId, regionIds, assets, name, pitch, mute }: VoiceTrack): StudioDoc {
  const at = doc.tracks.findIndex((t) => t.id === trackId);
  const source = doc.tracks[at];
  if (!source) return doc;
  const regions = source.regions.flatMap((r) => {
    const assetId = r.assetId && regionIds.includes(r.id) ? assets.get(r.assetId) : undefined;
    return assetId ? [{ ...r, assetId, sung: r.sung?.map((n) => ({ ...n, pitch: clamp(n.pitch + pitch, 0, 140) })) ?? null, takes: [], take: "" }] : [];
  });
  if (regions.length === 0) return doc;
  const tracks = [...doc.tracks];
  tracks.splice(at, 0, { ...copyTrack({ ...source, regions }, name.slice(0, 200)), mute: false });
  const split: StudioSplit = { jobId, kind: "voice", muteTrack: mute ? source.id : "", muted: false, assets: [...assets.values()] };
  return { ...doc, tracks, splits: [...doc.splits, split] };
}
