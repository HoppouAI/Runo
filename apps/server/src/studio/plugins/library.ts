import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { rm, writeFile, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pluginRate, type StudioPlugin, type StudioPluginInfo, type StudioPluginRun } from "@runo/shared";
import { config, paths } from "../../config";
import { newId } from "../../db/database";
import { installPluginHost, pluginHostReady } from "../../setup/python-env";
import { PluginHost } from "./host";

type Found = StudioPlugin & { path: string; pick: string };
type Scanned = Record<string, { stamp: string; plugins: Found[]; error: string }>;

const cacheFile = resolve(config.dataDir, "studio-plugins.json");
const ownFolder = resolve(config.dataDir, "vst");
const scanMs = 90_000;
const deepest = 5;

export const pluginFolders = () => {
  const home = homedir();
  const usual = { win32: [join(process.env.CommonProgramFiles ?? "C:\\Program Files\\Common Files", "VST3"), ...(process.env.LOCALAPPDATA ? [join(process.env.LOCALAPPDATA, "Programs", "Common", "VST3")] : [])], darwin: ["/Library/Audio/Plug-Ins/VST3", join(home, "Library/Audio/Plug-Ins/VST3")], linux: ["/usr/lib/vst3", "/usr/local/lib/vst3", join(home, ".vst3")] } as Partial<Record<NodeJS.Platform, string[]>>;
  return [...(usual[process.platform] ?? []), ownFolder];
};

function insideBundle(bundle: string) {
  if (process.platform !== "win32" || !statSync(bundle).isDirectory()) return [bundle];
  const dir = join(bundle, "Contents", process.arch === "arm64" ? "arm64-win" : "x86_64-win");
  return existsSync(dir) ? readdirSync(dir).filter((f) => /\.vst3$/i.test(f)).map((f) => join(dir, f)) : [];
}

function pluginFiles(dir: string, depth = 0): string[] {
  if (depth > deepest || !existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = join(dir, e.name);
      if (/\.vst3$/i.test(e.name)) return insideBundle(full);
      return e.isDirectory() ? pluginFiles(full, depth + 1) : [];
    });
  } catch {
    return [];
  }
}

const stampOf = (path: string) => {
  const { mtimeMs, size } = statSync(path);
  return `${Math.round(mtimeMs)}-${size}`;
};
const idOf = ({ maker, name, instrument }: Pick<Found, "maker" | "name" | "instrument">) => createHash("sha256").update(`${maker}|${name}|${instrument}`).digest("hex").slice(0, 16);

export class PluginLibrary {
  private host = new PluginHost();
  private scanned: Scanned = {};
  private byId = new Map<string, Found>();
  private work: Promise<void> | null = null;
  private doing: "installing" | "scanning" | null = null;
  error = "";

  constructor() {
    try {
      this.scanned = JSON.parse(readFileSync(cacheFile, "utf8")) as Scanned;
    } catch {
      this.scanned = {};
    }
    this.index();
  }

  private index() {
    this.byId.clear();
    for (const { plugins } of Object.values(this.scanned)) for (const p of plugins) if (!this.byId.has(p.id)) this.byId.set(p.id, p);
  }

  get stage() {
    return this.doing ?? (pluginHostReady() ? "ready" : "off");
  }

  list(): StudioPluginInfo[] {
    if (!pluginHostReady()) return [];
    return [...this.byId.values()].map(({ id, name, maker, category, instrument }) => ({ id, name, maker, category, instrument })).sort((a, b) => a.name.localeCompare(b.name));
  }

  broken() {
    return Object.entries(this.scanned).flatMap(([path, { error }]) => (error ? [`${path.split(/[\\/]/).pop()}: ${error}`] : []));
  }

  file(id: string) {
    return this.byId.get(id) ?? null;
  }

  plugin(id: string): StudioPlugin | null {
    const found = this.byId.get(id);
    if (!found) return null;
    const { path: _path, pick: _pick, ...plugin } = found;
    return plugin;
  }

  refresh(again = false) {
    this.work ??= this.look(again)
      .catch((err: unknown) => {
        this.error = err instanceof Error ? err.message : "The plugins could not be read";
      })
      .finally(() => {
        this.doing = null;
        this.work = null;
      });
    return this.work;
  }

  private async look(again: boolean) {
    this.error = "";
    mkdirSync(ownFolder, { recursive: true });
    if (!pluginHostReady()) {
      this.doing = "installing";
      await installPluginHost();
    }
    this.doing = "scanning";
    const next: Scanned = {};
    for (const path of new Set(pluginFolders().flatMap((dir) => pluginFiles(dir)))) {
      const stamp = stampOf(path);
      const old = this.scanned[path];
      next[path] = old?.stamp === stamp && !(again && old.error) ? old : await this.scan(path, stamp);
    }
    this.scanned = next;
    this.index();
    writeFileSync(cacheFile, JSON.stringify(next));
  }

  private async scan(path: string, stamp: string) {
    try {
      const { plugins } = await this.host.ask<{ plugins: Omit<Found, "id" | "path">[] }>({ job: "scan", path }, scanMs);
      return { stamp, error: "", plugins: plugins.map((p) => ({ ...p, id: idOf(p), path })) };
    } catch (err) {
      return { stamp, error: err instanceof Error ? err.message : "It did not open", plugins: [] };
    }
  }

  async runFile(run: StudioPluginRun, input: string, out: string) {
    const found = this.byId.get(run.id);
    if (!found || !pluginHostReady()) throw new Error("That plugin is not on this server");
    const { values, state, rides, notes, frames } = run;
    await this.host.ask({ job: "run", path: found.path, name: found.pick, values, state, rides, notes, frames, in: input, out }, 60_000 + (frames / pluginRate) * 2000);
  }

  async run(run: StudioPluginRun, audio: Uint8Array) {
    const dir = resolve(paths.tmp, "studio-plugins");
    mkdirSync(dir, { recursive: true });
    const base = resolve(dir, newId());
    try {
      await writeFile(`${base}.in`, audio);
      await this.runFile(run, `${base}.in`, `${base}.out`);
      return await readFile(`${base}.out`);
    } finally {
      await Promise.all(["in", "out"].map((end) => rm(`${base}.${end}`, { force: true })));
    }
  }
}

let shared: PluginLibrary | null = null;
export const pluginLibrary = () => (shared ??= new PluginLibrary());
