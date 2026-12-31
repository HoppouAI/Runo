import { useEffect } from "react";
import { create } from "zustand";
import type { StudioDoc, StudioRegion, StudioSplitStart, StudioSplitState, StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { useStreams } from "@/features/player/stream-store";
import type { SplitChoice } from "@/features/stems/split-picker";
import { api } from "@/lib/api";
import { onServerEvent } from "@/lib/use-server-events";
import { assetBuffer, holdStems, loadStems, releaseStems, useAssets } from "./engine/assets";
import { assetSaved } from "./engine/uploads";
import { watchStems } from "./live-pump";
import { useMake } from "./make/make-store";
import { findRegion } from "./model";
import { maxTracks, settleSplit, uses, withStems, type Ending } from "./split-doc";
import { mayEdit, useStudio } from "./studio-store";

const endings = new Map<string, Ending>();
const checking = new Set<string>();
const unused = new Map<string, number>();
const songs = new Set<string>();

export const splitWords = {
  split: { doing: "Splitting", cancel: "Cancel Split", failed: "The split failed" },
  voice: { doing: "Converting", cancel: "Cancel Conversion", failed: "The conversion failed" },
  dry: { doing: "Cleaning up", cancel: "Stop Cleaning Up", failed: "The recording could not be cleaned up" },
  song: { doing: "Generating", cancel: "Stop Generating", failed: "The song could not be made" },
};

const songSplit = (id: string) => useStudio.getState().doc.splits.find((s) => s.jobId === id)?.song;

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
  if (!mayEdit()) return;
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
  useStudio.getState().growFrom(first.track.id, (now) => withStems(now, ids, { jobId, stems }, mute));
}

function settleAll() {
  const { doc, rewrite } = useStudio.getState();
  const over = doc.splits.filter((s) => endings.has(s.jobId));
  if (over.length > 0) rewrite((d) => over.reduce((next, s) => settleSplit(next, s.jobId, endings.get(s.jobId) as Ending), d));
}

export async function checkSplit(jobId: string, announced = false) {
  if (checking.has(jobId) || endings.has(jobId)) return;
  checking.add(jobId);
  try {
    const { projectId, doc } = useStudio.getState();
    const state = await api.get<StudioSplitState>(`/studio/${songSplit(jobId) ? "songs" : "splits"}/${jobId}`);
    if (state.stream) useStreams.getState().seed([state.stream]);
    if (state.stage !== "done" && state.stage !== "failed" && state.stage !== "cancelled") return;
    const split = doc.splits.find((s) => s.jobId === jobId);
    const landed = state.stage === "done";
    if (landed) await loadStems(doc, state.ready);
    if (useStudio.getState().projectId !== projectId) return;
    endings.set(jobId, { landed, ready: new Set(state.ready), made: state.made });
    const { rewrite } = useStudio.getState();
    rewrite((d) => settleSplit(d, jobId, endings.get(jobId) as Ending));
    releaseStems(jobId);
    const told = announced || useMake.getState().runs.some((r) => r.songIds.includes(jobId));
    if (state.stage === "failed" && !told) toast.error(state.error || splitWords[split?.kind ?? "split"].failed);
    if (landed && split) {
      const silent = split.assets.length - state.ready.length;
      const count = state.ready.length;
      if (split.kind === "song") toast.success(`${state.made?.title || "The new song"} is finished${split.muteTrack ? ". The original track is muted" : ""}`);
      else if (split.kind !== "split") toast.success(`${split.kind === "voice" ? "The new voice is in" : "The clean copy is in"}${split.muteTrack ? ". The original track is muted" : ""}`);
      else if (count === 0) toast.info("Every part was silent, so no tracks were added");
      else toast.success(`${count} ${count === 1 ? "stem is" : "stems are"} in${silent > 0 ? `, ${silent} silent ${silent === 1 ? "one was" : "ones were"} left out` : ""}${split.muteTrack ? ". The original track is muted" : ""}`);
    }
  } catch {
    return;
  } finally {
    checking.delete(jobId);
  }
}

export async function cancelSplit(jobId: string) {
  const song = songSplit(jobId);
  if (song) await api.post(`/jobs/${song.job}/songs/${jobId}/cancel`).catch(() => toast.error("Only the person who started this song can stop it"));
  else await api.post(`/jobs/${jobId}/cancel`).catch(() => undefined);
  setTimeout(() => void checkSplit(jobId, true), 600);
}

export function resumeSplits(doc: StudioDoc) {
  for (const split of doc.splits) {
    endings.delete(split.jobId);
    holdStems(split.jobId, split.assets);
  }
}

export function joinSplits(before: StudioDoc, now: StudioDoc) {
  const known = new Set(before.splits.map((s) => s.jobId));
  for (const split of now.splits) if (!known.has(split.jobId) && !endings.has(split.jobId)) holdStems(split.jobId, split.assets);
  const open = new Set(now.splits.map((s) => s.jobId));
  for (const split of before.splits) {
    if (open.has(split.jobId)) continue;
    if (uses(now, split.assets)) void loadStems(now, split.assets).finally(() => releaseStems(split.jobId));
    else releaseStems(split.jobId);
  }
}

export function useSplitWatch() {
  useEffect(() => {
    const jobs = () => [...new Set(Object.values(useAssets.getState().splitting))];
    const look = () => {
      const { doc } = useStudio.getState();
      const { splitting } = useAssets.getState();
      for (const { jobId, assets } of doc.splits) {
        if (!endings.has(jobId) && assets.some((id) => !splitting[id])) holdStems(jobId, assets);
      }
      for (const job of jobs()) {
        const known = !!songSplit(job);
        const wanted = known || uses(doc, Object.keys(splitting).filter((id) => splitting[id] === job));
        unused.set(job, wanted ? 0 : (unused.get(job) ?? 0) + 1);
        const undone = songs.has(job) && !known;
        if (unused.get(job) === 3) undone ? releaseStems(job) : void cancelSplit(job);
        if (!undone) void checkSplit(job);
      }
    };
    look();
    const offStems = watchStems();
    const timer = setInterval(look, 4000);
    const offEvents = onServerEvent((event) => {
      if (event.type === "song" && jobs().includes(event.song.id)) {
        if (event.song.status === "done" || event.song.status === "failed" || event.song.status === "cancelled") void checkSplit(event.song.id, true);
        return;
      }
      if (event.type !== "job" || !jobs().includes(event.job.id)) return;
      if (event.job.stage === "done" || event.job.stage === "failed" || event.job.stage === "cancelled") void checkSplit(event.job.id, true);
    });
    return () => {
      clearInterval(timer);
      offEvents();
      offStems();
    };
  }, []);
}

useStudio.subscribe((s, p) => {
  if (s.doc.splits !== p.doc.splits) for (const split of s.doc.splits) if (split.song) songs.add(split.jobId);
  if (s.doc !== p.doc && s.doc.splits.length > 0 && endings.size > 0) settleAll();
});
