import type { StudioDoc, StudioHeardLine, StudioLyricLine, StudioTrack, SyncedLine } from "@runo/shared";
import { assetBuffer } from "../engine/assets";
import { secondsPerBeat } from "../model";

export type LyricClip = { assetId: string; from: number; seconds: number; at: number; rate: number };

const mostClips = 400;
const near = 0.02;

export function lyricClips(track: StudioTrack | undefined, bpm: number): LyricClip[] {
  const spb = secondsPerBeat(bpm);
  const clips: LyricClip[] = [];
  for (const region of [...(track?.regions ?? [])].sort((a, b) => a.start - b.start)) {
    const { assetId, rate } = region;
    if (region.kind !== "audio" || !assetId || region.reversed) continue;
    const from = region.offset * rate;
    const whole = assetBuffer(assetId)?.duration ?? Infinity;
    const end = region.start + region.length;
    for (let start = region.start; start < end - 1e-6 && clips.length < mostClips; start += region.loop) {
      const length = region.loop > 0 ? Math.min(region.loop, end - start) : region.length;
      const seconds = Math.min(length * spb * rate, whole - from);
      if (seconds > 0.05) clips.push({ assetId, from, seconds, at: start * spb, rate });
      if (region.loop <= 0) break;
    }
  }
  return clips;
}

export const clipGaps = (clips: LyricClip[]) =>
  clips.map(({ assetId, from, seconds, at }, i) => {
    const before = clips[i - 1];
    return { assetId, from, seconds, gap: before ? Math.max(0, at - before.at - before.seconds / before.rate) : 0 };
  });

const spotIn = (clip: LyricClip, from: number, to: number) => {
  const start = clip.at + Math.max(0, from - clip.from) / clip.rate;
  return { start, end: start + Math.max(0, to - from) / clip.rate };
};

export function heardLines(lines: StudioHeardLine[], clips: LyricClip[], trackId: string): StudioLyricLine[] {
  return lines.flatMap(({ text, clip: index, from, to }) => {
    const clip = clips[index];
    return clip ? [{ text, trackId, assetId: clip.assetId, from, to, ...spotIn(clip, from, to) }] : [];
  });
}

export function placedLines({ tracks, bpm, lyricTimes }: StudioDoc): SyncedLine[] {
  const clips = new Map(tracks.filter((t) => t.type === "audio").map((t) => [t.id, lyricClips(t, bpm)]));
  const seen = new Map<string, number>();
  return lyricTimes.flatMap(({ text, trackId, assetId, from, to, start, end }) => {
    const home = (clips.get(trackId) ?? []).filter((c) => c.assetId === assetId);
    const holders = home.length ? home : [...clips.values()].map((list) => list.filter((c) => c.assetId === assetId)).find((list) => list.length);
    if (!holders) return [{ text, start, end }];
    const key = `${assetId} ${from}`;
    const turn = seen.get(key) ?? 0;
    seen.set(key, turn + 1);
    const clip = holders.filter((c) => from >= c.from - near && from < c.from + c.seconds)[turn];
    return clip ? [{ text, ...spotIn(clip, from, to) }] : [];
  });
}
