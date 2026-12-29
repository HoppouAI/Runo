import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import type { DownloadItem } from "@runo/shared";
import { config } from "../config";

const onWindows = process.platform === "win32";
const exe = onWindows ? "uv.exe" : "uv";
const uvRelease = process.env.RUNO_UV_RELEASE ?? "https://github.com/astral-sh/uv/releases/latest/download/";

export const helperPackages = ["matchering==2.0.6", "numpy>=1.26"];
const helperFloors = ["numba>=0.60"];
export const pythonGb = 0.2;

export const pythonPaths = {
  uvDir: resolve(config.binDir, "uv"),
  root: resolve(config.binDir, "python"),
  venv: resolve(config.binDir, "python", "venv"),
  interpreters: resolve(config.binDir, "python", "interpreters"),
  cache: resolve(config.binDir, "python", "cache"),
};

const marker = () => resolve(pythonPaths.venv, "runo-packages.json");

export function venvPython() {
  return onWindows ? resolve(pythonPaths.venv, "Scripts", "python.exe") : resolve(pythonPaths.venv, "bin", "python");
}

export function bundledUv() {
  return resolve(pythonPaths.uvDir, exe);
}

export function findUv() {
  const onPath = (process.env.PATH ?? "").split(delimiter).filter(Boolean).map((dir) => resolve(dir, exe));
  const candidates = [bundledUv(), resolve(config.binDir, exe), resolve(homedir(), ".local", "bin", exe), resolve(homedir(), ".cargo", "bin", exe), ...onPath];
  return candidates.find((p) => existsSync(p)) ?? null;
}

export function pythonReady() {
  if (!existsSync(venvPython()) || !existsSync(marker())) return false;
  try {
    return JSON.stringify(JSON.parse(readFileSync(marker(), "utf8"))) === JSON.stringify(helperPackages);
  } catch {
    return false;
  }
}

export function uvAsset() {
  const arch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : null;
  if (!arch) return null;
  if (onWindows) return `uv-${arch}-pc-windows-msvc.zip`;
  if (process.platform === "linux") return `uv-${arch}-unknown-linux-gnu.tar.gz`;
  if (process.platform === "darwin") return `uv-${arch}-apple-darwin.tar.gz`;
  return null;
}

export function uvDownload(): DownloadItem | null {
  const asset = uvAsset();
  if (existsSync(bundledUv()) || !asset) return null;
  return { id: `tool:uv`, label: "uv, for the Python helpers", url: `${uvRelease}${asset}`, dest: resolve(pythonPaths.uvDir, asset), bytes: 0, received: 0, state: "pending", error: "" };
}

export function pythonItems(): DownloadItem[] {
  if (pythonReady()) return [];
  const uv = uvDownload();
  const items: DownloadItem[] = uv ? [uv] : [];
  items.push({ id: "tool:python", label: "Python helpers for Match a Song and LoRA merging", url: "", dest: pythonPaths.venv, bytes: 0, received: 0, state: "pending", error: "" });
  return items;
}

function findFile(dir: string, name: string): string | null {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry === name && statSync(full).isFile()) return full;
    if (statSync(full).isDirectory()) {
      const found = findFile(full, name);
      if (found) return found;
    }
  }
  return null;
}

export async function unpackUv(archive: string) {
  const dir = dirname(archive);
  const tar = onWindows ? resolve(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
  const code = await new Promise<number | null>((done) => {
    const child = spawn(tar, ["-xf", archive, "-C", dir], { windowsHide: true, stdio: "ignore" });
    child.on("error", () => done(-1));
    child.on("exit", done);
  });
  if (code !== 0) throw new Error("could not unpack the uv download");
  rmSync(archive, { force: true });
  for (const name of onWindows ? ["uv.exe", "uvx.exe", "uvw.exe"] : ["uv", "uvx"]) {
    const found = findFile(dir, name);
    const target = resolve(dir, name);
    if (found && found !== target) renameSync(found, target);
    if (found && !onWindows) chmodSync(target, 0o755);
  }
  if (!existsSync(bundledUv())) throw new Error("the uv download did not have uv in it");
}

function uvEnv() {
  const env: NodeJS.ProcessEnv = { ...process.env, UV_PYTHON_INSTALL_DIR: pythonPaths.interpreters, UV_CACHE_DIR: pythonPaths.cache, UV_PYTHON_PREFERENCE: "only-managed" };
  delete env.VIRTUAL_ENV;
  return env;
}

function runUv(uv: string, args: string[]) {
  return new Promise<void>((done, fail) => {
    const child = spawn(uv, args, { env: uvEnv(), windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d: Buffer) => (err = (err + d.toString("utf8")).slice(-2000)));
    child.on("error", (e) => fail(new Error(`could not start uv: ${e.message}`)));
    child.on("close", (code) => (code === 0 ? done() : fail(new Error(err.trim().split("\n").slice(-3).join("\n") || `uv exited with code ${code}`))));
  });
}

const pluginPackages = ["pedalboard==0.9.26"];
const pluginMarker = () => resolve(pythonPaths.venv, "runo-plugins.json");

export function pluginHostReady() {
  try {
    return existsSync(venvPython()) && readFileSync(pluginMarker(), "utf8") === JSON.stringify(pluginPackages);
  } catch {
    return false;
  }
}

export async function installPluginHost() {
  await ensurePython();
  const uv = findUv();
  if (!uv) throw new Error("uv is missing, run setup again so it can download it");
  await runUv(uv, ["pip", "install", "--quiet", "--link-mode", "copy", "--python", venvPython(), ...pluginPackages]);
  writeFileSync(pluginMarker(), JSON.stringify(pluginPackages));
  rmSync(pythonPaths.cache, { recursive: true, force: true });
}

let building: Promise<void> | null = null;

export function ensurePython() {
  if (pythonReady()) return Promise.resolve();
  if (building) return building;
  building = (async () => {
    const uv = findUv();
    if (!uv) throw new Error("uv is missing, run setup again so it can download it");
    mkdirSync(pythonPaths.root, { recursive: true });
    if (!existsSync(venvPython())) await runUv(uv, ["venv", "--quiet", "--python", "3.12", pythonPaths.venv]);
    await runUv(uv, ["pip", "install", "--quiet", "--link-mode", "copy", "--python", venvPython(), ...helperPackages, ...helperFloors]);
    writeFileSync(marker(), JSON.stringify(helperPackages));
    rmSync(pythonPaths.cache, { recursive: true, force: true });
  })().finally(() => {
    building = null;
  });
  return building;
}

export async function helperCommand(script: string): Promise<{ cmd: string; args: string[] } | null> {
  if (!pythonReady() && findUv()) await ensurePython().catch(() => undefined);
  if (pythonReady()) return { cmd: venvPython(), args: [script] };
  const uv = findUv();
  return uv ? { cmd: uv, args: ["run", "--quiet", "--script", script] } : null;
}
