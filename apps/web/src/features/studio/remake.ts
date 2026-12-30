import { voiceClipMinutes, type StudioRemake, type StudioSplit, type StudioSplitStart, type StudioTrack } from "@runo/shared";
import { api } from "@/lib/api";
import { withCopies } from "./copy-track";
import { assetBuffer, holdStems, useAssets } from "./engine/assets";
import { assetSaved } from "./engine/uploads";
import { maxTracks } from "./split-doc";
import { cancelSplit } from "./splits";
import { mayEdit, useStudio } from "./studio-store";

const maxFiles = 20;

export type Clips = { trackId: string; ids: string[] };

export const noClips: Clips = { trackId: "", ids: [] };

export function remakeable(track: StudioTrack) {
  const { splitting } = useAssets.getState();
  return track.regions.filter((r) => r.kind === "audio" && r.assetId && !splitting[r.assetId]);
}

export function pickClips(track: StudioTrack, regionId?: string): Clips {
  const { regionIds } = useStudio.getState();
  const all = remakeable(track).map((r) => r.id);
  const picked = regionId && regionIds.includes(regionId) ? regionIds : regionId ? [regionId] : all;
  return { trackId: track.id, ids: all.filter((id) => picked.includes(id)) };
}

export function useClips({ trackId, ids }: Clips) {
  const track = useStudio((s) => s.doc.tracks.find((t) => t.id === trackId));
  const alone = !!track && track.regions.every((r) => ids.includes(r.id));
  return { track, alone, title: `${track?.name ?? "This track"}${alone ? "" : `, ${ids.length} ${ids.length === 1 ? "clip" : "clips"}`}` };
}

type Wish = { kind: StudioSplit["kind"]; path: string; names: string[]; pitch?: number; mute: boolean };

export async function remake<Body extends StudioRemake>({ trackId, ids }: Clips, { kind, path, names, pitch = 0, mute }: Wish, extra: Omit<Body, keyof StudioRemake>) {
  if (!mayEdit()) return;
  const { doc, projectId } = useStudio.getState();
  const track = doc.tracks.find((t) => t.id === trackId);
  const assetIds = [...new Set(track?.regions.flatMap((r) => (r.assetId && ids.includes(r.id) ? [r.assetId] : [])) ?? [])];
  if (!track || assetIds.length === 0) throw new Error("Those clips are gone");
  if (doc.tracks.length + names.length > maxTracks) throw new Error(`A project can have ${maxTracks} tracks, remove some first`);
  if (assetIds.length > maxFiles) throw new Error(`That is ${assetIds.length} different recordings, select up to ${maxFiles} clips and do those`);
  const lengths = assetIds.map((id) => assetBuffer(id)?.duration ?? 0);
  if (lengths.some((s) => s > voiceClipMinutes * 60)) throw new Error(`One of these recordings is longer than ${voiceClipMinutes} minutes. Export the part you need and import it again`);
  await Promise.all(assetIds.map(assetSaved));
  const { jobId, stems } = await api.post<StudioSplitStart>(path, { ...extra, projectId, name: track.name.slice(0, 160), assetIds, seconds: lengths.reduce((a, b) => a + b, 0) });
  if (useStudio.getState().projectId !== projectId) return void cancelSplit(jobId);
  holdStems(jobId, stems.map((s) => s.assetId));
  const copies = names.map((name, n) => ({
    name: `${track.name} (${name})`,
    assets: new Map(
      assetIds.flatMap((id, i) => {
        const stem = stems[n * assetIds.length + i];
        return stem ? [[id, stem.assetId] as const] : [];
      }),
    ),
  }));
  useStudio.getState().growFrom(trackId, (now) => withCopies(now, { jobId, kind, trackId, regionIds: ids, copies, pitch, mute }));
}
