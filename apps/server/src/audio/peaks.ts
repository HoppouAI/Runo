import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { peakBuckets, type PeaksDetail } from "@opensuno/shared";
import { paths } from "../config";
import { toMonoPcm } from "./ffmpeg";
import { songMp3Path } from "./files";

export type Peaks = { peaks: number[]; duration: number };

const sampleRate = 4000;
const buckets = peakBuckets.overview;
const pending = new Map<string, Promise<Peaks>>();

export function peaksPath(id: string, detail: PeaksDetail = "overview") {
  return resolve(paths.peaksCache, detail === "overview" ? `${id}.json` : `${id}.${detail}.json`);
}

export function peaksFromPcm(pcm: Buffer, rate = sampleRate, count = buckets): Peaks {
  const samples = Math.floor(pcm.length / 2);
  const duration = Math.round((samples / rate) * 100) / 100;
  if (samples === 0) return { peaks: [], duration: 0 };
  const per = samples / count;
  const peaks: number[] = [];
  let max = 0;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * per);
    const end = Math.min(samples, Math.floor((b + 1) * per));
    let peak = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(pcm.readInt16LE(i * 2));
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > max) max = peak;
  }
  const scale = max > 0 ? 1 / max : 0;
  return { peaks: peaks.map((p) => Math.round(p * scale * 1000) / 1000), duration };
}

export function songPeaks(id: string, detail: PeaksDetail = "overview"): Promise<Peaks> {
  const file = peaksPath(id, detail);
  if (existsSync(file)) return readFile(file, "utf8").then((t) => JSON.parse(t) as Peaks);
  const key = `${id}:${detail}`;
  const inflight = pending.get(key);
  if (inflight) return inflight;
  const task = (async () => {
    const pcm = await toMonoPcm(songMp3Path(id), sampleRate);
    const result = peaksFromPcm(pcm, sampleRate, peakBuckets[detail]);
    await mkdir(paths.peaksCache, { recursive: true });
    await writeFile(file, JSON.stringify(result));
    return result;
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
