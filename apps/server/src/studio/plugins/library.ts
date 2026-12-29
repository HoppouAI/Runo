import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { rm, writeFile, readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pluginRate, type StudioPlugin, type StudioPluginInfo, type StudioPluginRun } from "@runo/shared";
import { config, paths } from "../../config";
import { newId } from "../../db/database";
import { installPluginHost, pluginHostReady } from "../../setup/python-env";
import { ownFolder, pluginFiles, pluginFolders } from "./folders";
import { PluginHost } from "./host";

type Found = StudioPlugin & { path: string; pick: string };
type Scanned = Record<string, { stamp: string; plugins: Found[]; error: string }>;

const cacheFile = resolve(config.dataDir, "studio-plugins.json");
const scanMs = 90_000;
const quickFrames = 40 * pluginRate;

const stampOf = (path: string) => {
  const { mtimeMs, size } = statSync(path);
  return `${Math.round(mtimeMs)}-${size}`;
};
const idOf = ({ maker, name, instrument }: Pick<Found, "maker" | "name" | "instrument">) => createHash("sha256").update(`${maker}|${name}|${instrument}`).digest("hex").slice(0, 16);

export class PluginLibrary {
  private host = new PluginHost();
  private quick = new PluginHost();
  private scanned: Scanned = {};
  private byId = new Map<string, Found>();
  private work: Promise<void> | null = null;
  private doing: "installing" | "scanning" | null = null;
  private more = false;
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

  brokenIn(folder: string) {
    const inside = Object.entries(this.scanned).filter(([path]) => path === folder || path.startsWith(`${folder}${sep}`));
    return inside.every(([, { error }]) => error !== "");
  }

  refresh(again = false): Promise<void> {
    if (this.work) {
      this.more = true;
      return this.work;
    }
    this.work = this.look(again)
      .catch((err: unknown) => {
        this.error = err instanceof Error ? err.message : "The plugins could not be read";
      })
      .finally(() => {
        this.doing = null;
        this.work = null;
        if (!this.more) return;
        this.more = false;
        return this.refresh(true);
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
      const said = err instanceof Error ? err.message : "It did not open";
      return { stamp, error: /unsupported plugin|scan failure/i.test(said) ? "Not a 64 bit VST3 plugin that works on this computer" : said, plugins: [] };
    }
  }

  release() {
    this.host.stop();
    this.quick.stop();
  }

  async runFile(run: StudioPluginRun, input: string, out: string, signal?: AbortSignal) {
    const found = this.byId.get(run.id);
    if (!found || !pluginHostReady()) throw new Error("That plugin is not on this server");
    const { values, state, rides, notes, frames } = run;
    await (frames <= quickFrames ? this.quick : this.host).ask({ job: "run", path: found.path, name: found.pick, values, state, rides, notes, frames, in: input, out }, 60_000 + (frames / pluginRate) * 2000, signal);
  }

  async run(run: StudioPluginRun, audio: Uint8Array, signal?: AbortSignal) {
    const dir = resolve(paths.tmp, "studio-plugins");
    mkdirSync(dir, { recursive: true });
    const base = resolve(dir, newId());
    try {
      await writeFile(`${base}.in`, audio);
      await this.runFile(run, `${base}.in`, `${base}.out`, signal);
      return await readFile(`${base}.out`);
    } finally {
      await Promise.all(["in", "out"].map((end) => rm(`${base}.${end}`, { force: true })));
    }
  }
}

let shared: PluginLibrary | null = null;
export const pluginLibrary = () => (shared ??= new PluginLibrary());
