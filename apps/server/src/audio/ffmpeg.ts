import { spawn } from "node:child_process";
import { open, readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { paths } from "../config";

export class FfmpegError extends Error {}

function binary() {
  if (!ffmpegPath) throw new FfmpegError("ffmpeg is not available on this platform");
  return ffmpegPath;
}

function run(args: string[], input?: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary(), ["-hide_banner", "-loglevel", "error", "-nostdin", ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new FfmpegError(Buffer.concat(err).toString("utf8").trim() || `ffmpeg exited with ${code}`));
    });
    if (input) {
      child.stdin.on("error", () => undefined);
      child.stdin.end(input);
    } else child.stdin.end();
  });
}

async function runToPath(args: string[], input?: Buffer): Promise<Buffer> {
  const dest = resolve(paths.tmp, `ffmpeg-${Date.now()}-${Math.floor(Math.random() * 1e9)}.tmp`);
  try {
    await run([...args, dest], input);
    return await readFile(dest);
  } finally {
    await rm(dest, { force: true });
  }
}

const mediaFormats = "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mp3,ogg,flac,wav,w64,aac,aiff,asf,flv,mpegts,mpeg,avi,caf,ac3,eac3,amr,ape,wv,au,opus,adts,live_flv";
const kept: Record<string, string> = { opus: ".ogg", vorbis: ".ogg", mp3: ".mp3", aac: ".m4a", flac: ".flac" };

async function audioCodec(input: string) {
  const text = await new Promise<string>((done, fail) => {
    const child = spawn(binary(), ["-hide_banner", "-nostdin", "-format_whitelist", mediaFormats, "-i", input], { stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    child.stderr.setEncoding("utf8").on("data", (d: string) => (said += d));
    child.on("error", fail);
    child.on("close", () => done(said));
  });
  return /Stream #0:\d+.*?: Audio: (\w+)/.exec(text)?.[1] ?? "";
}

export async function pullAudio(input: string, dest: (ext: string) => string) {
  const codec = await audioCodec(input);
  if (!codec) throw new FfmpegError("There is no audio in that file");
  const from = ["-y", "-format_whitelist", mediaFormats, "-i", input, "-map", "0:a:0", "-map_metadata", "-1"];
  const ext = kept[codec];
  if (ext && ext !== ".flac") {
    const same = await run([...from, "-c:a", "copy", dest(ext)]).then(() => true, () => false);
    if (same) return ext;
    await rm(dest(ext), { force: true });
  }
  await run([...from, "-c:a", "flac", dest(".flac")]);
  return ".flac";
}

const af = (filter?: string) => (filter ? ["-af", filter] : []);

export const loudnessTarget = { lufs: -14, peak: -1, maxBoost: 12 } as const;

function runLog(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary(), ["-hide_banner", "-nostats", "-loglevel", "info", "-nostdin", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    const err: Buffer[] = [];
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) => {
      const text = Buffer.concat(err).toString("utf8");
      if (code === 0) resolve(text);
      else reject(new FfmpegError(text.trim().split("\n").pop() || `ffmpeg exited with ${code}`));
    });
  });
}

export async function measureLoudness(input: string, filter?: string) {
  const log = await runLog(["-i", input, "-vn", "-af", filter ? `${filter},ebur128=peak=true` : "ebur128=peak=true", "-f", "null", "-"]);
  const last = (re: RegExp) => [...log.matchAll(re)].pop()?.[1];
  const lufs = Number(last(/\bI:\s+(-?[\d.]+) LUFS/g));
  const peakText = last(/\bPeak:\s+(-?[\d.]+|-inf) dBFS/g);
  const peak = peakText === "-inf" ? -Infinity : Number(peakText);
  const shortTerm = [...log.matchAll(/\bt:\s+([\d.]+)\s.*?\bS:\s+(-?[\d.]+|-inf)/g)].map((m) => ({ t: Number(m[1]), s: m[2] === "-inf" ? -120 : Number(m[2]) }));
  return { lufs, peak, shortTerm };
}

export function loudestStart(shortTerm: { t: number; s: number }[], seconds: number) {
  if (!shortTerm.length) return 0;
  const end = shortTerm[shortTerm.length - 1]!.t;
  if (end <= seconds) return 0;
  let best = 0;
  let bestSum = -Infinity;
  for (let start = 0; start + seconds <= end; start += 1) {
    const inside = shortTerm.filter((f) => f.t >= start + 3 && f.t <= start + seconds);
    const sum = inside.reduce((a, f) => a + Math.pow(10, f.s / 10), 0);
    if (sum > bestSum) [best, bestSum] = [start, sum];
  }
  return best;
}

export function excerptMp3(input: string, start: number, seconds: number, filter?: string) {
  const fades = `afade=t=in:d=0.3,afade=t=out:st=${(seconds - 1).toFixed(2)}:d=1`;
  return runToPath(["-ss", start.toFixed(2), "-t", seconds.toFixed(2), "-i", input, "-vn", "-af", filter ? `${filter},${fades}` : fades, "-ac", "2", "-ar", "48000", "-codec:a", "libmp3lame", "-b:a", "160k", "-f", "mp3"]);
}

export async function loudnessFilter(input: string) {
  const { lufs, peak } = await measureLoudness(input);
  if (!Number.isFinite(lufs) || lufs <= -69) return "";
  const gain = Math.min(loudnessTarget.lufs - lufs, loudnessTarget.peak - peak, loudnessTarget.maxBoost);
  return Number.isFinite(gain) && Math.abs(gain) >= 0.1 ? `volume=${gain.toFixed(2)}dB` : "";
}

export function toWav48k(input: string, filter?: string) {
  return run(["-i", input, "-vn", ...af(filter), "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"]);
}

export function toF32Pcm48k(input: string) {
  return run(["-i", input, "-vn", "-ac", "2", "-ar", "48000", "-f", "f32le", "-acodec", "pcm_f32le", "pipe:1"]);
}

export function toFloatWav(input: string) {
  return run(["-i", input, "-vn", "-ar", "48000", "-f", "wav", "-acodec", "pcm_f32le", "pipe:1"]);
}

export function toF32Mono(input: string, rate: number, filter?: string) {
  return run(["-i", input, "-vn", ...af(filter), "-ac", "1", "-ar", String(rate), "-f", "f32le", "-acodec", "pcm_f32le", "pipe:1"]);
}

export const toF32Mono16k = (input: string, filter?: string) => toF32Mono(input, 16000, filter);

export function wavToF32(wav: Buffer) {
  return run(["-i", "pipe:0", "-ac", "2", "-ar", "48000", "-f", "f32le", "-acodec", "pcm_f32le", "pipe:1"], wav);
}

export function f32ToWav(pcm: Buffer) {
  return run(["-f", "f32le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"], pcm);
}

export function f32ToFloatWavFile(pcm: Buffer, dest: string) {
  return run(["-y", "-f", "f32le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-f", "wav", "-acodec", "pcm_f32le", dest], pcm);
}

export function toFlac48k(input: string, filter?: string) {
  return runToPath(["-i", input, "-vn", ...af(filter), "-ac", "2", "-ar", "48000", "-c:a", "flac", "-f", "flac"]);
}

export function crossfadeOnto(base: string, start: number, end: number, tail: Buffer, overlap: number) {
  const norm = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
  const graph = `[0:a]atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)},asetpts=PTS-STARTPTS,${norm}[a];[1:a]${norm}[b];[a][b]acrossfade=d=${overlap}:c1=qsin:c2=qsin[out]`;
  return run(["-i", base, "-f", "wav", "-i", "pipe:0", "-filter_complex", graph, "-map", "[out]", "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"], tail);
}

export function dropWavStart(wav: Buffer, seconds: number) {
  return run(["-f", "wav", "-i", "pipe:0", "-af", `atrim=start=${seconds.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.12`, "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"], wav);
}

export function joinToWav48k(first: string, second: string, gap: number) {
  const norm = "aresample=48000,aformat=sample_fmts=s16:channel_layouts=stereo";
  const graph = `[0:a]${norm},apad=pad_dur=${gap.toFixed(3)}[a];[1:a]${norm}[b];[a][b]concat=n=2:v=0:a=1[out]`;
  return run(["-i", first, "-i", second, "-filter_complex", graph, "-map", "[out]", "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"]);
}

export function layerOverWav48k(base: string, layer: Buffer, gain = 0.7) {
  const norm = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
  const graph = `[0:a]${norm}[a];[1:a]${norm},volume=${gain}[b];[a][b]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.97:level=false[out]`;
  return run(["-i", base, "-i", "pipe:0", "-filter_complex", graph, "-map", "[out]", "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"], layer);
}

export function writeFlac(wav: Buffer, dest: string) {
  return run(["-y", "-f", "wav", "-i", "pipe:0", "-c:a", "flac", dest], wav);
}

const f32In = ["-f", "f32le", "-ar", "48000", "-ac", "2", "-i", "pipe:0"];

export function filterF32(pcm: Buffer, filter: string) {
  return run([...f32In, "-af", filter, "-ac", "2", "-ar", "48000", "-f", "f32le", "-acodec", "pcm_f32le", "pipe:1"], pcm);
}

export function f32ToFlacFile(pcm: Buffer, dest: string, filter?: string) {
  return run(["-y", ...f32In, ...af(filter), "-ar", "48000", "-c:a", "flac", "-sample_fmt", "s32", "-bits_per_raw_sample", "24", dest], pcm);
}

export function toFlacFile(input: string, dest: string, maxSeconds?: number) {
  return run(["-y", "-i", input, "-vn", ...(maxSeconds ? ["-t", String(maxSeconds)] : []), "-ac", "2", "-ar", "48000", "-c:a", "flac", dest]);
}

export async function flacSeconds(path: string) {
  const file = await open(path, "r");
  try {
    const head = Buffer.alloc(26);
    await file.read(head, 0, 26, 0);
    if (head.toString("latin1", 0, 4) !== "fLaC") return 0;
    const rate = head.readUIntBE(18, 3) >> 4;
    return rate ? ((head[21] as number) % 16 * 2 ** 32 + head.readUInt32BE(22)) / rate : 0;
  } finally {
    await file.close();
  }
}

export function toFlac(wav: Buffer) {
  return runToPath(["-y", "-f", "wav", "-i", "pipe:0", "-c:a", "flac", "-f", "flac"], wav);
}

export function toFloatWavFile(input: string, dest: string, filter?: string, sampleRate = 48000) {
  return run(["-y", "-i", input, "-vn", ...af(filter), "-ac", "2", "-ar", String(sampleRate), "-f", "wav", "-acodec", "pcm_f32le", dest]);
}

export function toWavFile(input: string, dest: string) {
  return run(["-y", "-i", input, "-vn", "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", dest]);
}

export function toWav16k(input: string, filter?: string) {
  return run(["-i", input, "-vn", ...af(filter), "-ac", "1", "-ar", "16000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"]);
}

export function toMp3(input: string | Buffer, bitrate = 192, filter?: string) {
  const out = ["-vn", ...af(filter), "-ac", "2", "-ar", "48000", "-codec:a", "libmp3lame", "-b:a", `${bitrate}k`, "-f", "mp3"];
  if (typeof input === "string") return runToPath(["-i", input, ...out]);
  return run(["-f", "wav", "-i", "pipe:0", ...out, "pipe:1"], input);
}

const shareCodecs = { mp3: ["-codec:a", "libmp3lame", "-b:a", "320k", "-f", "mp3"], m4a: ["-codec:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-f", "mp4"] };

export function toShareFile(input: string, dest: string, format: keyof typeof shareCodecs, title: string) {
  return run(["-y", "-i", input, "-vn", "-ac", "2", "-ar", "48000", "-map_metadata", "-1", "-metadata", `title=${title}`, ...shareCodecs[format], dest]);
}

export function stillVideo(picture: string, audio: string, dest: string, seconds: number) {
  const video = ["-c:v", "libx264", "-preset", "ultrafast", "-tune", "stillimage", "-crf", "20", "-pix_fmt", "yuv420p", "-g", "60"];
  return run(["-y", "-loop", "1", "-framerate", "1", "-i", picture, "-i", audio, "-map", "0:v", "-map", "1:a:0", ...video, "-c:a", "copy", "-t", seconds.toFixed(2), "-map_metadata", "-1", "-movflags", "+faststart", "-f", "mp4", dest]);
}

export function toMonoMp3(input: string, bitrate = 64) {
  return runToPath(["-i", input, "-vn", "-ac", "1", "-ar", "32000", "-codec:a", "libmp3lame", "-b:a", `${bitrate}k`, "-f", "mp3"]);
}

export function toMonoPcm(input: string, sampleRate = 4000) {
  return run(["-i", input, "-vn", "-ac", "1", "-ar", String(sampleRate), "-f", "s16le", "-acodec", "pcm_s16le", "pipe:1"]);
}

export function wavDuration(wav: Buffer) {
  const dataBytes = Math.max(0, wav.length - 44);
  return Math.round((dataBytes / (48000 * 2 * 2)) * 100) / 100;
}
