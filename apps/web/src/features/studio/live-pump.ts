import type { StudioDoc, StudioRegion } from "@runo/shared";
import { useStreams } from "@/features/player/stream-store";
import { decode, liveRegion, noteLive, useAssets } from "./engine/assets";
import { addPiece, liveStem } from "./engine/live-stems";
import { player } from "./engine/player";
import { regionEnd, secondsPerBeat } from "./model";
import { followStream } from "./song-tracks";
import { muteEarly } from "./split-doc";
import { useStudio } from "./studio-store";

const busy = new Set<string>();
const misses = new Map<string, number>();
const mostMisses = 5;
const ahead = 2;

const wanted = (id: string) => useAssets.getState().splitting[id];

function heardIn(region: StudioRegion, doc: StudioDoc, beat: number) {
  const spb = secondsPerBeat(doc.bpm);
  if (beat >= regionEnd(region)) return 0;
  return region.offset + Math.min(region.length * spb, Math.max(0, beat - region.start) * spb + ahead);
}

function handOver(jobId: string) {
  const { doc, rewrite } = useStudio.getState();
  const split = doc.splits.find((s) => s.jobId === jobId);
  if (!split?.muteTrack || split.muted) return;
  const beat = player.position();
  const caught = doc.tracks.every((t) =>
    t.regions.every((r) => {
      if (!r.assetId || !split.assets.includes(r.assetId)) return true;
      const live = liveRegion(r);
      return !!live && live.filled / live.rate >= Math.min(live.frames / live.rate, heardIn(r, doc, beat)) - 0.01;
    }),
  );
  if (caught) rewrite((d) => muteEarly(d, jobId));
}

const newSong = (id: string) => useStudio.getState().doc.splits.find((s) => s.jobId === id)?.song;

function followSongs() {
  const { doc, rewrite } = useStudio.getState();
  const { streams } = useStreams.getState();
  for (const { jobId, song } of doc.splits) {
    const stream = song && streams[jobId];
    if (stream && followStream(useStudio.getState().doc, stream) !== useStudio.getState().doc) rewrite((d) => followStream(d, stream));
  }
}

async function pull(id: string) {
  busy.add(id);
  try {
    for (;;) {
      const stream = useStreams.getState().streams[id];
      const next = liveStem(id)?.pieces.length ?? 0;
      const song = newSong(id);
      const total = song?.seconds ?? stream?.total;
      if (!stream || !total || next >= stream.chunks || !wanted(id)) return;
      const res = await fetch(`/media/stream/${encodeURIComponent(id)}/${next}.flac`);
      if (!res.ok) throw new Error(`piece ${next} ${res.status}`);
      const buffer = await decode(await res.arrayBuffer());
      const job = wanted(id);
      if (!job) return;
      misses.delete(id);
      if (addPiece(id, total, buffer, !!song)) noteLive();
      handOver(job);
    }
  } catch {
    const count = (misses.get(id) ?? 0) + 1;
    misses.set(id, count);
    if (count <= mostMisses) setTimeout(pumpStems, 800 * count);
  } finally {
    busy.delete(id);
  }
}

export function pumpStems() {
  followSongs();
  const { streams } = useStreams.getState();
  for (const id of Object.keys(useAssets.getState().splitting)) {
    const stream = streams[id];
    if (!stream || (!stream.total && !newSong(id)) || busy.has(id) || (misses.get(id) ?? 0) > mostMisses) continue;
    if (stream.chunks > (liveStem(id)?.pieces.length ?? 0)) void pull(id);
  }
}

export function watchStems() {
  pumpStems();
  const offStreams = useStreams.subscribe(pumpStems);
  const offAssets = useAssets.subscribe((s, p) => {
    if (s.splitting !== p.splitting) pumpStems();
  });
  return () => {
    offStreams();
    offAssets();
  };
}
