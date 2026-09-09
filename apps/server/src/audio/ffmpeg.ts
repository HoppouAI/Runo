import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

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

const af = (filter?: string) => (filter ? ["-af", filter] : []);

export function toWav48k(input: string, filter?: string) {
  return run(["-i", input, "-vn", ...af(filter), "-ac", "2", "-ar", "48000", "-f", "wav", "-acodec", "pcm_s16le", "pipe:1"]);
}

export function toMp3(input: string | Buffer, bitrate = 192, filter?: string) {
  const source = typeof input === "string" ? ["-i", input] : ["-f", "wav", "-i", "pipe:0"];
  const args = [...source, "-vn", ...af(filter), "-ac", "2", "-ar", "48000", "-codec:a", "libmp3lame", "-b:a", `${bitrate}k`, "-f", "mp3", "pipe:1"];
  return typeof input === "string" ? run(args) : run(args, input);
}

export function toMonoMp3(input: string, bitrate = 64) {
  return run(["-i", input, "-vn", "-ac", "1", "-ar", "32000", "-codec:a", "libmp3lame", "-b:a", `${bitrate}k`, "-f", "mp3", "pipe:1"]);
}

export function toMonoPcm(input: string, sampleRate = 4000) {
  return run(["-i", input, "-vn", "-ac", "1", "-ar", String(sampleRate), "-f", "s16le", "-acodec", "pcm_s16le", "pipe:1"]);
}

export function wavDuration(wav: Buffer) {
  const dataBytes = Math.max(0, wav.length - 44);
  return Math.round((dataBytes / (48000 * 2 * 2)) * 100) / 100;
}
