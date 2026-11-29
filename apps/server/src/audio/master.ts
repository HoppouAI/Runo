import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { MasterIntensity, MasterStyle } from "@runo/shared";
import { paths } from "../config";
import { measureLoudness, toFloatWavFile } from "./ffmpeg";

type Band = { threshold: number; ratio: number; attack: number; release: number };
type Tone = [kind: "low" | "peak" | "high", freq: number, gain: number, q?: number];

const tones: Record<MasterStyle, { eq: Tone[]; width: number; lowAttack: number }> = {
  balanced: { eq: [["low", 90, 0.5], ["peak", 300, -1, 1], ["high", 9000, 1]], width: 0, lowAttack: 30 },
  warm: { eq: [["low", 120, 2], ["peak", 3000, -1, 1], ["high", 9000, -1.5]], width: 0, lowAttack: 35 },
  bright: { eq: [["peak", 250, -1, 1], ["peak", 3500, 1.5, 0.8], ["high", 10000, 2.5]], width: 0.12, lowAttack: 30 },
  punchy: { eq: [["low", 60, 2], ["peak", 350, -2, 1], ["peak", 2500, 1, 1], ["high", 10000, 1]], width: 0.08, lowAttack: 45 },
};

const levels: Record<MasterIntensity, { lufs: number; scale: number; ratio: number }> = {
  light: { lufs: -14, scale: 0.6, ratio: 1.5 },
  medium: { lufs: -11, scale: 1, ratio: 2 },
  strong: { lufs: -9, scale: 1.3, ratio: 3 },
};

const workLufs = -18;
const ceiling = 0.891;

const lin = (db: number) => Math.pow(10, db / 20).toFixed(5);
const db = (n: number) => `${n.toFixed(2)}dB`;

function eqFilter([kind, freq, gain, q]: Tone, scale: number) {
  const g = (gain * scale).toFixed(2);
  if (kind === "low") return `lowshelf=f=${freq}:g=${g}:t=s:w=0.7`;
  if (kind === "high") return `highshelf=f=${freq}:g=${g}:t=s:w=0.7`;
  return `equalizer=f=${freq}:g=${g}:t=q:w=${q ?? 1}`;
}

function comp({ threshold, ratio, attack, release }: Band) {
  return `acompressor=threshold=${lin(threshold)}:ratio=${ratio.toFixed(2)}:attack=${attack}:release=${release}:knee=6:makeup=1`;
}

export function masterChain(style: MasterStyle, intensity: MasterIntensity, preGain: number) {
  const tone = tones[style];
  const level = levels[intensity];
  const bands: Band[] = [
    { threshold: -22, ratio: level.ratio, attack: tone.lowAttack, release: 300 },
    { threshold: -22, ratio: Math.max(1.2, level.ratio * 0.8), attack: 15, release: 200 },
    { threshold: -26, ratio: level.ratio, attack: 5, release: 120 },
  ];
  const pre = ["highpass=f=25:p=2", `volume=${db(preGain)}`, ...tone.eq.map((t) => eqFilter(t, level.scale))].join(",");
  const split = `${pre},acrossover=split=120 4000:order=4th[lo][mid][hi]`;
  const squeeze = bands.map((b, i) => `[${["lo", "mid", "hi"][i]}]${comp(b)}[${["lo", "mid", "hi"][i]}c]`).join(";");
  const width = tone.width ? `,extrastereo=m=${(1 + tone.width * level.scale).toFixed(3)}:c=0` : "";
  return `${split};${squeeze};[loc][midc][hic]amix=inputs=3:normalize=0${width}`;
}

const limiter = (gain: number) => `volume=${db(gain)},aresample=192000,alimiter=limit=${ceiling}:attack=5:release=80:level=0:latency=1,aresample=48000`;

export async function masterFilter(input: string, style: MasterStyle, intensity: MasterIntensity) {
  const source = await measureLoudness(input);
  if (!Number.isFinite(source.lufs) || source.lufs <= -60) throw new Error("This song is too quiet to master");
  const chain = masterChain(style, intensity, Math.min(workLufs - source.lufs, 18));
  const target = levels[intensity].lufs;
  const shapedPath = resolve(paths.tmp, `master-${Date.now()}-${Math.floor(Math.random() * 1e9)}.wav`);
  try {
    await toFloatWavFile(input, shapedPath, chain);
    const shaped = await measureLoudness(shapedPath);
    let gain = Math.min(target - shaped.lufs, 18);
    const limited = await measureLoudness(shapedPath, limiter(gain));
    if (limited.lufs < target - 0.3) gain += Math.min(target - limited.lufs, 4);
    return `${chain},${limiter(gain)}`;
  } finally {
    await rm(shapedPath, { force: true });
  }
}
