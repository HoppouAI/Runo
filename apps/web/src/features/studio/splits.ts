import { useEffect } from "react";
import { create } from "zustand";
import type { StudioDoc, StudioRegion, StudioSplit, StudioSplitStart, StudioSplitState, StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import type { SplitChoice } from "@/features/stems/split-picker";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";
import { assetBuffer, holdStems, loadStems, releaseStems, useAssets } from "./engine/assets";
import { assetSaved } from "./engine/uploads";
import { findRegion, newTrack, uid } from "./model";
import { useStudio } from "./studio-store";

type Ending = { landed: boolean; ready: Set<string> };

const endings = new Map<string, Ending>();
const checking = new Set<string>();
const unused = new Map<string, number>();
const maxTracks = 100;

export const useSplitDialog = create<{ ids: string[] }>(() => ({ ids: [] }));

export function splittable(track: StudioTrack) {
  const { splitting } = useAssets.getState();
  const regions = track.regions.filter((r) => r.kind === "audio" && r.assetId && !splitting[r.assetId]);
  return new Set(regions.map((r) => r.assetId)).size === 1 ? regions : [];
}

export function clipsWith(track: StudioTrack, region: StudioRegion) {
  const { regionIds } = useStudio.getState();
  if (!regionIds.includes(region.id)) return [region.id];
  return track.regions.filter((r) => r.assetId === region.assetId && regionIds.includes(r.id)).map((r) => r.id);
}

export async function splitRegions(ids: string[], choice: SplitChoice, mute: boolean) {
  const { doc, projectId } = useStudio.getState();
  const first = ids.flatMap((id) => findRegion(doc, id) ?? [])[0];
  const assetId = first?.region.assetId;
  if (!first || !assetId) throw new Error("That clip is gone");
  if (doc.tracks.length >= maxTracks) throw new Error(`A project can have ${maxTracks} tracks, remove some first`);
  const { name } = first.region;
  await assetSaved(assetId);
  const { jobId, stems } = await api.post<StudioSplitStart>(`/studio/assets/${assetId}/separate`, { ...choice, projectId, name: name.slice(0, 160), seconds: assetBuffer(assetId)?.duration ?? 0 });
  if (useStudio.getState().projectId !== projectId) return void cancelSplit(jobId);
  holdStems(jobId, stems.map((s) => s.assetId));
  useStudio.getState().edit((now) => {
    const at = now.tracks.findIndex((t) => t.regions.some((r) => ids.includes(r.id)));
    const source = now.tracks[at];
    if (!source) return now;
    const clips = source.regions.filter((r) => ids.includes(r.id));
    const tracks = [...now.tracks];
    for (const [i, stem] of stems.slice(0, maxTracks - now.tracks.length).entries()) {
      const regions = clips.map((r) => ({ ...r, id: uid(), name: `${r.name} (${stem.label})`.slice(0, 200), assetId: stem.assetId, sung: null }));
      tracks.splice(at + 1 + i, 0, newTrack({ ...now, tracks }, "audio", { name: stem.label, volume: source.volume, pan: source.pan, solo: source.solo, regions }));
    }
    const split: StudioSplit = { jobId, muteTrack: mute ? source.id : "", assets: stems.map((s) => s.assetId) };
    return { ...now, tracks, splits: [...now.splits, split] };
  });
}

const uses = (doc: StudioDoc, ids: string[]) => doc.tracks.some((t) => t.regions.some((r) => r.assetId && ids.includes(r.assetId)));

function settle(doc: StudioDoc, jobId: string, { landed, ready }: Ending): StudioDoc {
  const split = doc.splits.find((s) => s.jobId === jobId);
  if (!split) return doc;
  const lost = split.assets.filter((id) => !ready.has(id));
  const mute = landed && uses(doc, [...ready]) ? split.muteTrack : "";
  const tracks = doc.tracks.flatMap((t) => {
    const track = t.id === mute ? { ...t, mute: true, solo: false } : t;
    const regions = track.regions.filter((r) => !r.assetId || !lost.includes(r.assetId));
    if (regions.length === track.regions.length) return [track];
    return regions.length > 0 ? [{ ...track, regions }] : [];
  });
  return { ...doc, tracks, splits: doc.splits.filter((s) => s.jobId !== jobId) };
}

function settleAll() {
  const { doc, rewrite } = useStudio.getState();
  const over = doc.splits.filter((s) => endings.has(s.jobId));
  if (over.length > 0) rewrite((d) => over.reduce((next, s) => settle(next, s.jobId, endings.get(s.jobId) as Ending), d));
}

export async function checkSplit(jobId: string, announced = false) {
  if (checking.has(jobId) || endings.has(jobId)) return;
  checking.add(jobId);
  try {
    const { projectId, doc } = useStudio.getState();
    const state = await api.get<StudioSplitState>(`/studio/splits/${jobId}`);
    if (state.stage !== "done" && state.stage !== "failed" && state.stage !== "cancelled") return;
    const split = doc.splits.find((s) => s.jobId === jobId);
    const landed = state.stage === "done";
    if (landed) await loadStems(doc, state.ready);
    if (useStudio.getState().projectId !== projectId) return;
    endings.set(jobId, { landed, ready: new Set(state.ready) });
    const { rewrite } = useStudio.getState();
    rewrite((d) => settle(d, jobId, endings.get(jobId) as Ending));
    releaseStems(jobId);
    if (state.stage === "failed" && !announced) toast.error(state.error || "The split failed");
    if (landed && split) {
      const silent = split.assets.length - state.ready.length;
      const count = state.ready.length;
      if (count === 0) toast.info("Every part was silent, so no tracks were added");
      else toast.success(`${count} ${count === 1 ? "stem is" : "stems are"} in${silent > 0 ? `, ${silent} silent ${silent === 1 ? "one was" : "ones were"} left out` : ""}${split.muteTrack ? ". The original track is muted" : ""}`);
    }
  } catch {
    return;
  } finally {
    checking.delete(jobId);
  }
}

export async function cancelSplit(jobId: string) {
  await api.post(`/jobs/${jobId}/cancel`).catch(() => undefined);
  setTimeout(() => void checkSplit(jobId, true), 600);
}

export function resumeSplits(doc: StudioDoc) {
  for (const split of doc.splits) {
    endings.delete(split.jobId);
    holdStems(split.jobId, split.assets);
  }
}

export function useSplitWatch() {
  useEffect(() => {
    const jobs = () => [...new Set(Object.values(useAssets.getState().splitting))];
    const look = () => {
      const { doc } = useStudio.getState();
      const { splitting } = useAssets.getState();
      for (const job of jobs()) {
        const wanted = uses(doc, Object.keys(splitting).filter((id) => splitting[id] === job));
        unused.set(job, wanted ? 0 : (unused.get(job) ?? 0) + 1);
        if (unused.get(job) === 3) void cancelSplit(job);
        void checkSplit(job);
      }
    };
    look();
    const timer = setInterval(look, 4000);
    const offEvents = onServerEvent((event) => {
      if (event.type !== "job" || !jobs().includes(event.job.id)) return;
      if (event.job.stage === "done" || event.job.stage === "failed" || event.job.stage === "cancelled") void checkSplit(event.job.id, true);
    });
    return () => {
      clearInterval(timer);
      offEvents();
    };
  }, []);
}

useStudio.subscribe((s, p) => {
  if (s.doc !== p.doc && s.doc.splits.length > 0 && endings.size > 0) settleAll();
});
