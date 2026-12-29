import { latentReady, type Song, type SongSections } from "@runo/shared";
import type { PipelineDeps } from "../engine/pipeline";
import { lyricsAlignerPath } from "../setup/yue2-manifest";
import { latentFrameBytes, latentHz, readLatent } from "./files";
import { readLyricSync, syncSongLyrics } from "./lyric-sync";

const channels = latentFrameBytes / 4;
const minGap = 12;
const window = 8;

function blocks(latent: Buffer, step: number) {
  const data = new Float32Array(new Uint8Array(latent.subarray(0, latent.length - (latent.length % latentFrameBytes))).buffer);
  const frames = data.length / channels;
  const count = Math.floor(frames / step);
  const out: Float64Array[] = [];
  for (let b = 0; b < count; b++) {
    const v = new Float64Array(channels);
    const from = Math.round(b * step);
    const to = Math.min(frames, Math.round((b + 1) * step));
    for (let f = from; f < to; f++) for (let c = 0; c < channels; c++) v[c] = (v[c] as number) + (data[f * channels + c] as number);
    out.push(v);
  }
  const mean = new Float64Array(channels);
  const spread = new Float64Array(channels);
  for (const v of out) for (let c = 0; c < channels; c++) mean[c] = (mean[c] as number) + (v[c] as number) / out.length;
  for (const v of out) for (let c = 0; c < channels; c++) spread[c] = (spread[c] as number) + ((v[c] as number) - (mean[c] as number)) ** 2 / out.length;
  for (const v of out) {
    let norm = 0;
    for (let c = 0; c < channels; c++) {
      v[c] = ((v[c] as number) - (mean[c] as number)) / (Math.sqrt(spread[c] as number) || 1);
      norm += (v[c] as number) ** 2;
    }
    norm = Math.sqrt(norm) || 1;
    for (let c = 0; c < channels; c++) v[c] = (v[c] as number) / norm;
  }
  return out;
}

const dot = (a: Float64Array, b: Float64Array) => {
  let s = 0;
  for (let c = 0; c < a.length; c++) s += (a[c] as number) * (b[c] as number);
  return s;
};

export function detectSections(latent: Buffer, bpm: number) {
  const beat = 60 / (bpm > 0 ? bpm : 120);
  const blockSec = beat < 0.35 ? beat * 2 : beat;
  const vectors = blocks(latent, blockSec * latentHz);
  const n = vectors.length;
  const duration = Math.floor(latent.length / latentFrameBytes) / latentHz;
  const half = Math.max(2, Math.round(window / blockSec));
  if (n < half * 3) return [0, duration];
  const novelty = new Float64Array(n);
  for (let t = half; t < n - half; t++) {
    let score = 0;
    for (let i = -half; i < half; i++) {
      for (let j = -half; j < half; j++) {
        const sign = (i < 0) === (j < 0) ? 1 : -1;
        const taper = Math.exp(-(((i + 0.5) / half) ** 2 + ((j + 0.5) / half) ** 2) * 2);
        score += sign * taper * dot(vectors[t + i] as Float64Array, vectors[t + j] as Float64Array);
      }
    }
    novelty[t] = Math.max(0, score);
  }
  const values = [...novelty].filter((v) => v > 0);
  const avg = values.reduce((s, v) => s + v, 0) / (values.length || 1);
  const gap = Math.max(1, Math.round(minGap / blockSec));
  const peaks = [...novelty.keys()].filter((t) => (novelty[t] as number) > avg && novelty.slice(Math.max(0, t - gap), t + gap + 1).every((v) => v <= (novelty[t] as number)));
  const picked: number[] = [];
  for (const t of peaks.sort((a, b) => (novelty[b] as number) - (novelty[a] as number))) {
    if (picked.every((p) => Math.abs(p - t) >= gap)) picked.push(t);
  }
  const cuts = picked.map((t) => Math.round(t * blockSec * 100) / 100).filter((s) => s >= minGap / 2 && s <= duration - minGap / 2);
  return [0, ...cuts.sort((a, b) => a - b), duration];
}

export const hasSungLyrics = (song: Song) => !song.instrumental && !!song.lyrics.trim() && song.lyrics.trim() !== "[Instrumental]";

export async function timedLines(deps: PipelineDeps, song: Song) {
  if (!hasSungLyrics(song)) return null;
  const saved = await readLyricSync(song.id);
  if (saved) return saved.lines;
  if (!lyricsAlignerPath() && (!latentReady(song) || !((deps.engine.status().state === "ready" && deps.engine.canGenerate()) ||deps.engine.servers.usable("lyrics")))) return null;
  return syncSongLyrics(deps, song).then(
    (sync) => sync.lines,
    () => null,
  );
}

const isTag = (text: string) => /^\[[^\]]*\]$/.test(text.trim());

function tagStarts(lines: { text: string; start: number }[]) {
  return lines.flatMap((line, i) => {
    if (!isTag(line.text)) return [];
    const next = lines.slice(i + 1).find((l) => !isTag(l.text));
    return next ? [next.start] : [];
  });
}

export async function songSections(song: Song): Promise<SongSections> {
  const sync = await readLyricSync(song.id);
  const latent = await readLatent(song.id);
  const duration = latent ? Math.floor(latent.length / latentFrameBytes) / latentHz : song.duration;
  const detected = latent ? detectSections(latent, song.bpm).slice(1, -1) : [];
  const tagged = sync ? tagStarts(sync.lines).filter((t) => t >= 4 && t <= duration - 4) : [];
  const marks = [...tagged, ...detected.filter((d) => tagged.every((t) => Math.abs(t - d) > 8))].sort((a, b) => a - b);
  const sections = [0, ...marks.filter((m, i) => i === 0 || m - (marks[i - 1] as number) > 4), duration];
  return { sections, lines: sync ? sync.lines.map((l) => ({ text: l.text, start: l.start })) : null };
}
