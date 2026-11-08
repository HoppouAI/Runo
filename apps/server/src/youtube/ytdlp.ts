import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { chmod, readdir, rm } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { spawn } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { isYoutubeUrl, type YoutubeInfo } from "@runo/shared";
import { paths } from "../config";

const onWindows = process.platform === "win32";
const asset = onWindows ? "yt-dlp.exe" : process.platform === "darwin" ? "yt-dlp_macos" : "yt-dlp_linux";
const downloadUrl = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`;
const separator = "\u001f";
const jsRuntime = ["--js-runtimes", `${process.versions.bun ? "bun" : "node"}:${process.execPath}`];
const refused = /http error 403|unable to download video data|forbidden/i;

export class YoutubeError extends Error {}

export function ytdlpPath() {
  return resolve(paths.youtube, onWindows ? "yt-dlp.exe" : "yt-dlp");
}

export function ytdlpInstalled() {
  return existsSync(ytdlpPath());
}

let cached: { path: string; version: string } | null = null;

function run(binary: string, args: string[], onLine?: (line: string) => void) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolveRun, rejectRun) => {
    const child = spawn(binary, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const handle = (chunk: Buffer, out: boolean) => {
      const text = chunk.toString("utf8");
      if (out) stdout += text;
      else stderr += text;
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line && out) onLine?.(line);
      }
    };
    child.stdout.on("data", (c: Buffer) => handle(c, true));
    child.stderr.on("data", (c: Buffer) => handle(c, false));
    child.on("error", rejectRun);
    child.on("close", (code) => resolveRun({ code, stdout, stderr }));
  });
}

async function downloadYtdlp(onProgress: (ratio: number, detail: string) => void) {
  const dest = ytdlpPath();
  mkdirSync(paths.youtube, { recursive: true });
  onProgress(0, "Getting the video downloader");
  const res = await fetch(downloadUrl, { redirect: "follow" });
  if (!res.ok || !res.body) throw new YoutubeError(`Could not download the video downloader (HTTP ${res.status})`);
  const total = Number(res.headers.get("content-length") ?? 0);
  let received = 0;
  const body = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
  body.on("data", (chunk: Buffer) => {
    received += chunk.length;
    const ratio = total > 0 ? received / total : 0;
    onProgress(ratio, `Getting the video downloader, ${Math.round(ratio * 100)}%`);
  });
  try {
    await pipeline(body, createWriteStream(dest));
  } catch (err) {
    await rm(dest, { force: true });
    throw new YoutubeError(err instanceof Error ? err.message : "The downloader download failed");
  }
  if (!onWindows) await chmod(dest, 0o755).catch(() => undefined);
}

export async function youtubeVersion() {
  if (!ytdlpInstalled()) return "";
  const { code, stdout } = await run(ytdlpPath(), ["--version"]).catch(() => ({ code: 1, stdout: "" }));
  return code === 0 ? stdout.trim() : "";
}

export async function ensureYtdlp(onProgress: (ratio: number, detail: string) => void) {
  if (cached) return cached;
  if (!ytdlpInstalled()) await downloadYtdlp(onProgress);
  const binary = ytdlpPath();
  const { code, stderr } = await run(binary, ["--version"]).catch(() => ({ code: 1, stdout: "", stderr: "" }));
  if (code !== 0) {
    await rm(binary, { force: true });
    throw new YoutubeError(`The video downloader could not run and was removed, try again: ${stderr.trim().slice(0, 200) || "unknown error"}`);
  }
  cached = { path: binary, version: await youtubeVersion() };
  return cached;
}

function friendly(message: string) {
  const text = message.replace(/ERROR:\s*/gi, "").trim();
  if (/sign in to confirm|not a bot|cookies/i.test(text)) return "YouTube asked this machine to prove it is not a robot, that video cannot be downloaded right now";
  if (/private video/i.test(text)) return "That video is private";
  if (/age/i.test(text) && /restrict/i.test(text)) return "That video is age restricted, which needs a signed in account";
  if (/video unavailable|not available|removed/i.test(text)) return "That video is not available any more";
  if (refused.test(text)) return "YouTube refused to hand the video over this time, wait a minute and try the link again";
  if (/unsupported url|is not a valid url/i.test(text)) return "That link is not a video YouTube can give us";
  if (/no such file|not found|is not recognized/i.test(text)) return "The video downloader is missing, try again";
  const last = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop() ?? "";
  return last || "The video download failed";
}

export async function youtubeInfo(raw: string): Promise<YoutubeInfo> {
  const url = raw.trim();
  if (!isYoutubeUrl(url)) throw new YoutubeError("That does not look like a YouTube link");
  await ensureYtdlp(() => undefined);
  const template = ["%(id)s", "%(title)s", "%(uploader)s", "%(duration)s", "%(thumbnail)s"].join(separator);
  const { code, stdout, stderr } = await run(ytdlpPath(), [...jsRuntime, "--no-playlist", "--no-warnings", "--skip-download", "--print", template, url]);
  if (code !== 0) throw new YoutubeError(friendly(stderr));
  const line = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop() ?? "";
  const [id = "", title = "", uploader = "", duration = "", thumbnail = ""] = line.split(separator);
  if (!title) throw new YoutubeError("That video has no readable information");
  return { id, title, uploader, duration: Number(duration) || 0, thumbnail };
}

export async function downloadAudio(url: string, dir: string, onProgress: (ratio: number, detail: string) => void) {
  const trimmed = url.trim();
  if (!isYoutubeUrl(trimmed)) throw new YoutubeError("That does not look like a YouTube link");
  await ensureYtdlp(onProgress);
  const attempt = async () => {
    await rm(dir, { force: true, recursive: true });
    mkdirSync(dir, { recursive: true });
    onProgress(0, "Downloading the audio, 0%");
    let last = 0;
    return run(
      ytdlpPath(),
      [...jsRuntime, "--no-playlist", "--no-warnings", "--newline", "--progress", "--no-mtime", "--retries", "3", "--concurrent-fragments", "4", "-f", "bestaudio/best", "-o", resolve(dir, "audio.%(ext)s"), trimmed],
      (line) => {
        const match = /^\[download\]\s+([\d.]+)%/.exec(line);
        if (!match) return;
        const ratio = Math.min(1, Number(match[1]) / 100);
        if (ratio < 1 && ratio - last < 0.01) return;
        last = ratio;
        onProgress(ratio, `Downloading the audio, ${Math.round(ratio * 100)}%`);
      },
    );
  };
  let { code, stderr } = await attempt();
  if (code !== 0 && refused.test(stderr)) {
    onProgress(0, "YouTube refused the first try, trying again");
    await new Promise((r) => setTimeout(r, 3000));
    ({ code, stderr } = await attempt());
  }
  if (code !== 0) {
    await rm(dir, { force: true, recursive: true });
    throw new YoutubeError(friendly(stderr));
  }
  const files = (await readdir(dir)).filter((name) => !name.endsWith(".part"));
  if (files.length === 0) throw new YoutubeError("That video had no audio track");
  const path = resolve(dir, files.sort()[0] as string);
  onProgress(1, "Downloading the audio, 100%");
  return { path, name: basename(path) };
}

export function cleanupDownload(dir: string) {
  return rm(dir, { force: true, recursive: true });
}
