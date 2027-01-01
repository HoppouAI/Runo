import { execFile, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { promisify } from "node:util";
import type { DownloadItem, GpuBackend } from "@runo/shared";
import { paths } from "../config";
import { runoBinary, runoInstalled } from "./runo-manifest";

type Build = { asset: string; tag: string };
type Offer = Build & { url: string; bytes: number };

const releaseBase = process.env.RUNO_ENGINE_RELEASE ?? "https://github.com/HoppouAI/runo.cpp/releases/latest/download/";
const windowsVulkan = "runo-server-windows-vulkan.zip";
const linuxVulkan = "runo-server-linux-vulkan.tar.gz";
const linuxCuda = "runo-server-linux-cuda.tar.gz";
const cudaUpdate = (cuda: string) => `runo-server-linux-cuda-update-${cuda}.tar.gz`;
const cudaLibs = ["libcudart.so.12", "libcublas.so.12", "libcublasLt.so.12"];
const cudaBySize: Record<number, string> = { 749210000: "12.9" };
const firstRelease: Record<number, Build> = { 54532096: { asset: windowsVulkan, tag: "v0.1.0" }, 65565144: { asset: linuxVulkan, tag: "v0.1.0" } };
const oldestCudaDriver = 525;
const keepMs = 10 * 60_000;
const retryMs = 60_000;

const run = promisify(execFile);
const offers = new Map<string, { until: number; offer: Promise<Offer | null> }>();
const markerFile = () => resolve(paths.runoEngine, "build.json");
const tagIn = (url: string) => /\/releases\/download\/([^/]+)\//.exec(url)?.[1] ?? "";

export function cudaBuildRuns(smi: string) {
  const cards = smi
    .split(/\r?\n/)
    .map((line) => line.split(",").map((s) => Number.parseFloat(s)))
    .filter(([cap]) => cap !== undefined && !Number.isNaN(cap));
  return cards.length > 0 && cards.every(([cap = 0, driver = 0]) => driver >= oldestCudaDriver && ((cap >= 7 && cap < 8) || (cap >= 8.6 && cap < 9)));
}

async function cardsRunCuda() {
  try {
    const { stdout } = await run("nvidia-smi", ["--query-gpu=compute_cap,driver_version", "--format=csv,noheader"], { timeout: 5000, windowsHide: true });
    return cudaBuildRuns(stdout);
  } catch {
    return false;
  }
}

async function lookUp(asset: string): Promise<Offer | null> {
  const url = `${releaseBase}${asset}`;
  const signal = AbortSignal.timeout(8000);
  const first = await fetch(url, { method: "HEAD", redirect: "manual", signal });
  const direct = first.status >= 300 && first.status < 400 ? new URL(first.headers.get("location") ?? url, url).href : url;
  const res = first.ok ? first : await fetch(direct, { method: "HEAD", signal });
  if (!res.ok) return null;
  return { asset, tag: tagIn(direct), url: direct, bytes: Number(res.headers.get("content-length") ?? 0) };
}

function latest(asset: string) {
  const kept = offers.get(asset);
  if (kept && kept.until > Date.now()) return kept.offer;
  const entry = { until: Date.now() + keepMs, offer: lookUp(asset).catch(() => null) };
  offers.set(asset, entry);
  void entry.offer.then((offer) => {
    if (!offer) entry.until = Date.now() + retryMs;
  });
  return entry.offer;
}

export function installedBuild(): Build | null {
  if (!runoInstalled()) return null;
  try {
    const saved = JSON.parse(readFileSync(markerFile(), "utf8")) as Partial<Build> & { size?: number };
    if (saved.asset && saved.size === statSync(runoBinary()).size) return { asset: saved.asset, tag: saved.tag ?? "" };
    return null;
  } catch {
    return firstRelease[statSync(runoBinary()).size] ?? null;
  }
}

function installedCuda() {
  const files = cudaLibs.map((lib) => resolve(paths.runoEngine, lib));
  if (!files.every((f) => existsSync(f))) return "";
  const note = resolve(paths.runoEngine, "cuda-version.txt");
  const version = existsSync(note) ? readFileSync(note, "utf8").trim() : (cudaBySize[statSync(files[2] as string).size] ?? "");
  return /^\d+\.\d+$/.test(version) ? version : "";
}

async function latestCuda() {
  const full = await latest(linuxCuda);
  const version = installedCuda();
  const update = full && version ? await latest(cudaUpdate(version)) : null;
  return update && update.tag === full?.tag ? update : full;
}

const sameBuild = (a: string, b: string) => a === b || [a, b].every((asset) => asset.startsWith("runo-server-linux-cuda"));

async function wanted(backend: GpuBackend, installed: Build | null) {
  if (process.arch !== "x64") return null;
  if (process.platform === "win32") return latest(windowsVulkan);
  if (process.platform !== "linux") return null;
  if (backend === "cpu" && installed) return sameBuild(installed.asset, linuxCuda) ? latestCuda() : latest(installed.asset);
  const cuda = (backend === "cuda" || backend === "auto") && (await cardsRunCuda()) ? await latestCuda() : null;
  return cuda ?? latest(linuxVulkan);
}

export async function engineItems(backend: GpuBackend): Promise<DownloadItem[]> {
  const installed = installedBuild();
  if (runoInstalled() && (!installed || process.env.RUNO_CPP_ENGINE)) return [];
  const offer = await wanted(backend, installed);
  if (installed && (!offer || (sameBuild(offer.asset, installed.asset) && offer.tag === installed.tag))) return [];
  const plain = process.platform === "win32" ? windowsVulkan : process.platform === "linux" ? linuxVulkan : null;
  if (process.arch !== "x64" || !plain) return [];
  const { asset, url, bytes } = offer ?? { asset: plain, url: `${releaseBase}${plain}`, bytes: 0 };
  return [{ id: `engine:${asset}`, label: installed ? "Runo engine update" : "Runo engine", url, dest: resolve(paths.runoEngine, asset), bytes, received: 0, state: "pending", error: "" }];
}

export async function engineGb(backend: GpuBackend) {
  return (await engineItems(backend)).reduce((n, it) => n + (it.bytes || 3e7), 0) / 1e9;
}

export async function installEngine(it: DownloadItem, beforeSwap: () => Promise<void>) {
  const dir = dirname(it.dest);
  const fresh = resolve(dir, "incoming");
  rmSync(fresh, { recursive: true, force: true });
  mkdirSync(fresh, { recursive: true });
  try {
    await untar(it.dest, fresh);
    const name = basename(runoBinary());
    if (!existsSync(resolve(fresh, name))) throw new Error("the engine download has no server in it");
    const asset = basename(it.dest);
    const cuda = installedCuda();
    const keepsLibs = !!cuda && asset === cudaUpdate(cuda);
    if (asset.startsWith("runo-server-linux-cuda-update-") && !keepsLibs) throw new Error("the CUDA files this update needs are missing, run setup again to get the full download");
    if (process.platform !== "win32") chmodSync(resolve(fresh, name), 0o755);
    if (existsSync(resolve(dir, name))) await beforeSwap();
    rmSync(markerFile(), { force: true });
    for (const old of readdirSync(dir).filter((f) => !keepsLibs && (/^libcu.*\.so/.test(f) || f === "cuda-version.txt"))) rmSync(resolve(dir, old), { force: true });
    for (const f of readdirSync(fresh)) {
      rmSync(resolve(dir, f), { recursive: true, force: true });
      renameSync(resolve(fresh, f), resolve(dir, f));
    }
    writeFileSync(markerFile(), JSON.stringify({ asset: keepsLibs ? linuxCuda : asset, tag: tagIn(it.url), size: statSync(runoBinary()).size }));
    rmSync(it.dest, { force: true });
  } finally {
    rmSync(fresh, { recursive: true, force: true });
  }
}

async function untar(archive: string, dir: string) {
  const tar = process.platform === "win32" ? resolve(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
  const code = await new Promise<number | null>((done) => {
    const child = spawn(tar, ["-xf", archive, "-C", dir], { windowsHide: true, stdio: "ignore" });
    child.on("error", () => done(-1));
    child.on("exit", done);
  });
  if (code !== 0) throw new Error("could not unpack the engine download");
}
