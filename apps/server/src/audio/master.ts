import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { MasterIntensity, MasterPreset, MasterStyle } from "@runo/shared";
import { paths } from "../config";
import { excerptMp3, loudestStart, measureLoudness } from "./ffmpeg";
import { matchSong } from "./match";
import { bandSplits, eqCenters, presetFits, type PresetFit } from "./master-presets";

const previewSeconds = 30;
const ceiling = 0.977;
const info = new Map<string, Promise<{ lufs: number; start: number }>>();

const shape: Record<MasterIntensity, { eq: number; ratio: number; threshold: number; drive: number }> = {
  light: { eq: 0.5, ratio: 0.5, threshold: 4, drive: -2 },
  normal: { eq: 1, ratio: 1, threshold: 0, drive: 0 },
  heavy: { eq: 1.3, ratio: 1.6, threshold: -3, drive: 2.5 },
};

const lin = (db: number) => Math.pow(10, db / 20).toFixed(6);

function songInfo(path: string) {
  let found = info.get(path);
  if (!found) {
    found = measureLoudness(path).then(({ lufs, shortTerm }) => {
      if (!Number.isFinite(lufs) || lufs <= -60) throw new Error("This song is too quiet to master");
      return { lufs, start: loudestStart(shortTerm, previewSeconds) };
    });
    found.catch(() => info.delete(path));
    info.set(path, found);
  }
  return found;
}

function curve(gains: number[], scale: number) {
  const points = [[20, gains[0]!], ...eqCenters.map((f, i) => [f, gains[i]!]), [20000, gains[gains.length - 1]!]] as const;
  return points.map(([f, g]) => `entry(${f},${(g * scale).toFixed(2)})`).join(";");
}

export function masterChain(fit: PresetFit, intensity: MasterIntensity, sourceLufs: number) {
  const s = shape[intensity];
  const names = fit.bands.map((_, i) => `b${i}`);
  const split = `volume=${(fit.gain + fit.follow * (-14 - sourceLufs) + s.drive).toFixed(2)}dB,acrossover=split=${bandSplits.join(" ")}:order=4th${names.map((n) => `[${n}]`).join("")}`;
  const squeeze = fit.bands
    .map((b, i) => {
      const ratio = Math.min(20, 1 + (b.ratio - 1) * s.ratio);
      const threshold = Math.min(0, b.threshold + s.threshold);
      return `[${names[i]}]acompressor=threshold=${lin(threshold)}:ratio=${ratio.toFixed(3)}:attack=${b.attack}:release=${b.release}:knee=4:makeup=1[${names[i]}c]`;
    })
    .join(";");
  const eq = (gains: number[]) => `firequalizer=gain_entry='${curve(gains, s.eq)}':delay=0.05:accuracy=1`;
  const tone = `pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0-0.5*c1,channelsplit=channel_layout=stereo[mid][side];[mid]${eq(fit.mid)}[mid2];[side]${eq(fit.side)}[side2];[mid2][side2]amerge=inputs=2,pan=stereo|c0=c0+c1|c1=c0-c1,atrim=start=0.05,asetpts=PTS-STARTPTS`;
  const limit = `aresample=192000,alimiter=limit=${ceiling}:attack=1:release=40:level=0:latency=1,aresample=48000`;
  return `${split};${squeeze};${names.map((n) => `[${n}c]`).join("")}amix=inputs=${names.length}:normalize=0,${tone},${limit}`;
}

export async function masterFilter(input: string, preset: MasterPreset, intensity: MasterIntensity) {
  const { lufs } = await songInfo(input);
  return masterChain(presetFits[preset], intensity, lufs);
}

export async function masterPreview(songId: string, sourcePath: string, style: MasterStyle | "original", intensity: MasterIntensity, reference?: { id: string; path: string }) {
  const key = style === "original" ? "original" : style === "match" ? `match-${reference?.id}` : `${style}-${intensity}`;
  const cached = resolve(paths.masterCache, `preview-${songId}-${key}.mp3`);
  if (existsSync(cached)) return readFile(cached);
  const { start } = await songInfo(sourcePath);
  let audio: Buffer;
  if (style === "original") audio = await excerptMp3(sourcePath, start, previewSeconds);
  else if (style === "match") {
    if (!reference) throw new Error("Pick a song to match first");
    audio = await excerptMp3(await matchSong(songId, sourcePath, reference.id, reference.path), start, previewSeconds);
  } else audio = await excerptMp3(sourcePath, start, previewSeconds, await masterFilter(sourcePath, style, intensity));
  await writeFile(cached, audio);
  return audio;
}
