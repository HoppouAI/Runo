import { execFile, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { readdir, rm, stat } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { defaultPretrained, rvcPretrainedFile, rvcRates, type VoiceTrainerCard, type VoiceTrainerState, type VoiceTrainerStatus } from "@runo/shared";
import { config, paths } from "../config";
import { installedPretrained } from "./pretrained";
import { fetchRanges } from "../setup/fetch-ranges";
import { runoBytes, runoModelsBase } from "../setup/runo-manifest";
import { bundledUv, findUv, unpackUv, uvAsset, uvDownload } from "../setup/python-env";

const run = promisify(execFile);
const onWindows = process.platform === "win32";
const root = resolve(config.binDir, "voice-trainer");
const venv = resolve(root, "venv");
const cache = resolve(root, "cache");
const marker = resolve(root, "installed.json");
const release = "https://github.com/HoppouAI/hsvc-trainer/archive/refs/tags/v0.3.0.tar.gz";
const rvcRelease = "https://github.com/HoppouAI/rvc-trainer/archive/refs/tags/v0.2.0.tar.gz";
const layout = 1;

export const rvcFolder = () => {
  const own = process.env.RUNO_RVC_TRAINER?.trim();
  const dir = own ? resolve(own) : resolve(root, "rvc");
  return existsSync(resolve(dir, "rvc_trainer", "cli.py")) ? dir : null;
};

export const trainerModels = resolve(config.modelsDir, "hsvc-trainer");
export const trainerPython = onWindows ? resolve(venv, "Scripts", "python.exe") : resolve(venv, "bin", "python");

export const trainerEnv = (): NodeJS.ProcessEnv => ({ ...process.env, PYTHONUNBUFFERED: "1", PYTHONUTF8: "1", ...(rvcFolder() ? { PYTHONPATH: rvcFolder() as string } : {}) });

type Build = "cu126" | "cu130";
type Marker = { layout: number; build: Build; source: string; rvc?: string; cards: VoiceTrainerCard[] };
type Check = { cards: { index: number; name: string; total_mb: number; supported_by_this_install: boolean; meets_minimum: boolean }[]; downloads: { file: string; url: string; bytes: number }[] };

const unpackedGb: Record<Build, number> = onWindows ? { cu126: 4.2, cu130: 3.3 } : { cu126: 6.5, cu130: 5.5 };
const baseGb = 0.67;
const rvcGb = 1;

function sourceFolder() {
  const own = process.env.RUNO_VOICE_TRAINER?.trim();
  if (own && existsSync(resolve(own, "pyproject.toml"))) return resolve(own);
  return null;
}

function readMarker(): Marker | null {
  try {
    const found = JSON.parse(readFileSync(marker, "utf8")) as Marker;
    return found.layout === layout && existsSync(trainerPython) ? found : null;
  } catch {
    return null;
  }
}

async function folderBytes(dir: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) total += await folderBytes(full);
    else if (entry.isFile()) total += (await stat(full).catch(() => ({ size: 0 }))).size;
  }
  return total;
}

export function buildFor(capabilities: number[]): Build {
  if (capabilities.some((c) => c >= 12)) return "cu130";
  return capabilities.some((c) => c > 0 && c < 7.5) ? "cu126" : "cu130";
}

async function pickBuild(): Promise<Build> {
  const { stdout } = await run("nvidia-smi", ["--query-gpu=compute_cap", "--format=csv,noheader"], { timeout: 8000, windowsHide: true }).catch(() => {
    throw new Error("Training a voice needs an NVIDIA graphics card, and none was found");
  });
  return buildFor(stdout.split(/\r?\n/).map((l) => Number.parseFloat(l)).filter(Number.isFinite));
}

export class TrainerToolkit {
  private phase = "";
  private percent = 0;
  private error = "";
  private child: ChildProcess | null = null;
  private abort: AbortController | null = null;

  state(): VoiceTrainerState {
    if (this.abort) return "installing";
    if (readMarker()) return "ready";
    return (sourceFolder() || release) && ["win32", "linux"].includes(process.platform) && process.arch === "x64" ? "missing" : "unavailable";
  }

  further() {
    const found = readMarker();
    const [, major, minor] = /\/v(\d+)\.(\d+)/.exec(found?.source ?? "") ?? [];
    return !!found && (found.source === "folder" || Number(major) > 0 || Number(minor) >= 3);
  }

  rvc() {
    return !!readMarker()?.rvc && !!rvcFolder();
  }

  private old(found: Marker | null) {
    if (!found) return false;
    const rvcSource = process.env.RUNO_RVC_TRAINER?.trim() ? "folder" : rvcRelease;
    return (!sourceFolder() && found.source !== "folder" && found.source !== release) || (!!rvcSource && found.rvc !== rvcSource);
  }

  status(): VoiceTrainerStatus {
    const found = readMarker();
    return { state: this.state(), problem: this.error, step: this.phase, percent: Math.round(this.percent), cards: found?.cards ?? [], gigabytes: Math.round((unpackedGb[found?.build ?? "cu130"] + baseGb + (rvcRelease || this.rvc() ? rvcGb : 0)) * 10) / 10, outdated: this.old(found), rvc: this.rvc(), pretrained: installedPretrained() };
  }

  install() {
    if (this.abort || this.state() === "unavailable") return;
    this.error = "";
    const abort = new AbortController();
    this.abort = abort;
    void this.build(abort.signal)
      .catch((err: unknown) => {
        this.error = abort.signal.aborted ? "" : err instanceof Error ? err.message : String(err);
      })
      .finally(() => {
        this.abort = null;
        this.phase = "";
        this.percent = 0;
      });
  }

  cancel() {
    this.abort?.abort();
    this.child?.kill();
  }

  async remove() {
    this.error = "";
    for (const dir of [venv, cache, resolve(root, "source"), resolve(root, "rvc"), trainerModels]) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    await rm(marker, { force: true });
  }

  private at(phase: string, percent: number) {
    this.phase = phase;
    this.percent = Math.min(100, percent);
  }

  private async build(signal: AbortSignal) {
    this.at("Checking your graphics card", 0);
    const build = await pickBuild();
    mkdirSync(root, { recursive: true });
    const uv = await this.uv(signal);
    const source = sourceFolder() ?? (await this.download(release, "source", signal));
    const ownRvc = !!process.env.RUNO_RVC_TRAINER?.trim();
    if (rvcRelease && !ownRvc) await this.download(rvcRelease, "rvc", signal);
    const rvc = !rvcFolder() ? "" : ownRvc ? "folder" : rvcRelease;
    await rm(marker, { force: true });
    await this.packages(uv, source, build, signal);
    this.at("Checking that it runs", 0);
    const first = await this.check(signal);
    if (!first.cards.length) throw new Error("The trainer could not use your graphics card. Update its driver, then try again");
    await this.models(first.downloads, signal);
    if (rvc) await this.models((await this.check(signal, true)).downloads, signal);
    if (rvc && !installedPretrained().length) await this.original(signal);
    const cards = first.cards.map((c) => ({ index: c.index, name: c.name, totalMb: c.total_mb, supported: c.supported_by_this_install, enough: c.meets_minimum }));
    writeFileSync(marker, JSON.stringify({ layout, build, source: sourceFolder() ? "folder" : release, rvc, cards } satisfies Marker));
    await rm(cache, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => undefined);
  }

  private async original(signal: AbortSignal) {
    const files = rvcRates.map((rate) => rvcPretrainedFile(defaultPretrained, rate));
    const total = files.reduce((n, f) => n + runoBytes(f), 0);
    let before = 0;
    mkdirSync(paths.rvcBases, { recursive: true });
    for (const file of files) {
      await this.fetchFile(`${runoModelsBase}${file}`, resolve(paths.rvcBases, basename(file)), runoBytes(file), signal, (have) => this.at("Downloading the pretrained RVC model", ((before + have) / total) * 100));
      before += runoBytes(file);
    }
  }

  private async uv(signal: AbortSignal) {
    const found = findUv();
    if (found) return found;
    const item = uvDownload();
    if (!item || !uvAsset()) throw new Error("uv has no build for this computer");
    this.at("Downloading uv", 0);
    mkdirSync(dirname(item.dest), { recursive: true });
    const head = await fetch(item.url, { method: "HEAD", signal, redirect: "follow" });
    await this.fetchFile(item.url, item.dest, Number(head.headers.get("content-length") ?? 0), signal, () => undefined);
    await unpackUv(item.dest);
    return bundledUv();
  }

  private async download(url: string, name: string, signal: AbortSignal) {
    this.at("Downloading the trainer", 0);
    const res = await fetch(url, { signal, redirect: "follow" });
    if (!res.ok) throw new Error(`The trainer download answered ${res.status}`);
    const target = resolve(root, name === "rvc" ? "rvc.new" : name);
    await rm(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    const archive = resolve(target, "trainer.tar.gz");
    writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
    const tar = onWindows ? resolve(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
    await run(tar, ["-xf", archive, "-C", target], { windowsHide: true });
    unlinkSync(archive);
    const inner = (await readdir(target)).map((name) => resolve(target, name)).find((dir) => existsSync(resolve(dir, "pyproject.toml")));
    if (!inner) throw new Error("The trainer download was not complete, try again");
    if (name !== "rvc") return inner;
    const dest = resolve(root, "rvc");
    await rm(dest, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    renameSync(inner, dest);
    await rm(target, { recursive: true, force: true });
    return dest;
  }

  private async packages(uv: string, source: string, build: Build, signal: AbortSignal) {
    this.at("Downloading PyTorch", 0);
    const goal = unpackedGb[build] * 1e9;
    let looking = false;
    const watch = setInterval(() => {
      if (looking) return;
      looking = true;
      void folderBytes(cache)
        .then((bytes) => bytes > 0 && this.at("Downloading PyTorch", Math.min(97, (bytes / goal) * 100)))
        .finally(() => (looking = false));
    }, 2000);
    const env: NodeJS.ProcessEnv = { ...process.env, UV_PROJECT_ENVIRONMENT: venv, UV_CACHE_DIR: cache, UV_PYTHON_INSTALL_DIR: resolve(root, "python"), UV_PYTHON_PREFERENCE: "only-managed", UV_CONCURRENT_DOWNLOADS: "16", UV_HTTP_TIMEOUT: "120" };
    delete env.VIRTUAL_ENV;
    try {
      await new Promise<void>((done, fail) => {
        const child = spawn(uv, ["sync", "--project", source, "--frozen", "--no-dev", "--no-editable", "--python", "3.12", "--extra", build, "--quiet"], { env, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
        this.child = child;
        let err = "";
        child.stderr.on("data", (d: Buffer) => (err = (err + d.toString("utf8")).slice(-3000)));
        child.on("error", (e) => fail(new Error(`uv could not start: ${e.message}`)));
        child.on("close", (code) => (code === 0 && !signal.aborted ? done() : fail(new Error(err.trim().split("\n").slice(-3).join("\n") || `uv stopped with code ${code}`))));
      });
    } finally {
      clearInterval(watch);
      this.child = null;
    }
  }

  private check(signal: AbortSignal, rvc = false) {
    return new Promise<Check>((done, fail) => {
      const child = spawn(trainerPython, ["-m", rvc ? "rvc_trainer" : "hsvc_trainer", "check", "--models", trainerModels], { cwd: root, env: trainerEnv(), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      this.child = child;
      let found: Check | null = null;
      let err = "";
      createInterface({ input: child.stdout }).on("line", (line) => {
        try {
          const event = JSON.parse(line) as Check & { event: string };
          if (event.event === "check") found = event;
        } catch {
          return;
        }
      });
      child.stderr.on("data", (d: Buffer) => (err = (err + d.toString("utf8")).slice(-2000)));
      child.on("error", fail);
      child.on("close", () => {
        this.child = null;
        if (found && !signal.aborted) done(found);
        else fail(new Error(err.trim().split("\n").pop() || "The trainer did not start"));
      });
    });
  }

  private async models(files: Check["downloads"], signal: AbortSignal) {
    const total = files.reduce((n, f) => n + f.bytes, 0);
    let before = 0;
    for (const file of files) {
      const dest = resolve(trainerModels, file.file);
      if (!dest.startsWith(trainerModels) || !file.url.startsWith("https://huggingface.co/")) throw new Error("The trainer asked for a file from somewhere unexpected");
      mkdirSync(dirname(dest), { recursive: true });
      await this.fetchFile(file.url, dest, file.bytes, signal, (have) => this.at("Downloading the base voice", ((before + have) / total) * 100));
      before += file.bytes;
    }
  }

  private async fetchFile(url: string, dest: string, bytes: number, signal: AbortSignal, onProgress: (have: number) => void) {
    if (!bytes) throw new Error("The download server did not say how big the file is");
    const part = `${dest}.part`;
    await fetchRanges(url, part, bytes, signal, onProgress);
    if (statSync(part).size !== bytes) throw new Error("A download was not complete, try again");
    if (existsSync(dest)) unlinkSync(dest);
    renameSync(part, dest);
  }
}
