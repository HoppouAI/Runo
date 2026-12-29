import { fork, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { StudioExportFormat, StudioExportPart, StudioExportRequest, StudioExportState } from "@runo/shared";
import { toShareFile } from "../audio/ffmpeg";
import { config, paths } from "../config";
import { newId } from "../db/database";
import { pluginPrefix, StudioPluginRun } from "@runo/shared";
import { pluginLibrary } from "./plugins/library";
import type { PluginDone, RenderJob, RenderNews } from "./render-worker";

type Export = StudioExportState & { userId: string; dir: string; parts: StudioExportPart[]; format: StudioExportFormat; job: RenderJob | null; child: ChildProcess | null; endedAt: number };

const maxRunning = 2;
const maxPerUser = 4;
const keepMs = 60 * 60 * 1000;
const maxMs = 30 * 60 * 1000;
const root = resolve(paths.tmp, "studio-exports");
const worker = resolve(import.meta.dirname, "render-worker.ts");

let shared: StudioExports | null = null;
export const studioExports = () => (shared ??= new StudioExports());

class StudioExports {
  private items = new Map<string, Export>();
  private broken = !existsSync(resolve(config.root, "apps/web/src/features/studio/engine/render-server.ts"));

  constructor() {
    rmSync(root, { recursive: true, force: true });
    setInterval(() => this.sweep(), 10 * 60 * 1000).unref();
  }

  get works() {
    return !this.broken;
  }

  busy(userId: string) {
    return [...this.items.values()].filter((e) => e.userId === userId && !e.endedAt).length >= maxPerUser;
  }

  start(userId: string, { doc, parts, format = "wav" }: Pick<StudioExportRequest, "doc" | "parts"> & Partial<StudioExportRequest>, assets: Record<string, string>): StudioExportState {
    const id = newId();
    const dir = resolve(root, id);
    mkdirSync(dir, { recursive: true });
    const used = new Set(doc.tracks.flatMap((t) => t.effects.flatMap((e) => (e.type.startsWith(pluginPrefix) ? [e.type.slice(pluginPrefix.length)] : []))));
    const plugins = [...used].flatMap((plugin) => pluginLibrary().plugin(plugin) ?? []);
    const job = { doc, parts, assets, plugins, dir, files: parts.map((_, i) => resolve(dir, `${i}.wav`)) };
    const item: Export = { id, userId, dir, parts, format, job, stage: "waiting", progress: 0, error: "", child: null, endedAt: 0 };
    this.items.set(id, item);
    this.next();
    return this.stateOf(item);
  }

  private mine(id: string, userId: string) {
    const item = this.items.get(id);
    return item?.userId === userId ? item : null;
  }

  private stateOf = ({ id, stage, progress, error }: Export): StudioExportState => ({ id, stage, progress, error });

  state(id: string, userId: string) {
    const item = this.mine(id, userId);
    return item && this.stateOf(item);
  }

  file(id: string, userId: string, index: number) {
    const item = this.mine(id, userId);
    const part = item?.parts[index];
    return item?.stage === "done" && part ? { path: resolve(item.dir, `${index}.${item.format}`), name: `${part.name}.${item.format}` } : null;
  }

  drop(id: string, userId: string) {
    const item = this.mine(id, userId);
    if (item) this.forget(item);
  }

  private forget(item: Export) {
    this.items.delete(item.id);
    const clear = () => void rm(item.dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
    if (item.child) {
      item.child.once("exit", clear);
      item.child.kill("SIGKILL");
    } else clear();
    this.next();
  }

  private sweep() {
    for (const item of this.items.values()) if (item.endedAt && Date.now() - item.endedAt > keepMs) this.forget(item);
  }

  private next() {
    const items = [...this.items.values()];
    const running = items.filter((e) => e.stage === "running").length;
    for (const item of items.filter((e) => e.stage === "waiting").slice(0, Math.max(0, maxRunning - running))) this.run(item);
  }

  private async convert({ id, dir, parts, format }: Export) {
    if (format === "wav") return;
    for (const [i, part] of parts.entries()) {
      if (!this.items.has(id)) return;
      const wav = resolve(dir, `${i}.wav`);
      await toShareFile(wav, resolve(dir, `${i}.${format}`), format, part.name);
      await rm(wav, { force: true });
    }
  }

  private run(item: Export) {
    const child = fork(worker, [], { cwd: resolve(import.meta.dirname, "../.."), execArgv: ["--import", import.meta.resolve("tsx"), "--no-warnings"], stdio: ["ignore", "ignore", "pipe", "ipc"], serialization: "advanced" });
    item.stage = "running";
    item.child = child;
    let noise = "";
    let made = false;
    const timer = setTimeout(() => child.kill("SIGKILL"), maxMs);
    const end = (error: string) => {
      if (item.endedAt) return;
      clearTimeout(timer);
      Object.assign(item, { stage: error ? "failed" : "done", progress: error ? item.progress : 1, error, endedAt: Date.now(), child: null, job: null });
      if (child.exitCode === null) child.kill("SIGKILL");
      if (error) console.error(`studio export failed: ${error}${noise ? `\n${noise.slice(-2000)}` : ""}`);
      this.next();
    };
    child.stderr?.on("data", (d: Buffer) => {
      noise = (noise + d.toString("utf8")).slice(-4000);
    });
    child.on("message", (news: RenderNews) => {
      if ("ready" in news && item.job) child.send(item.job);
      else if ("plugin" in news) {
        const { plugin: call, run, input, out } = news;
        void Promise.resolve()
          .then(() => pluginLibrary().runFile(StudioPluginRun.parse(run), input, out))
          .then(
            () => ({ plugin: call, error: "" }),
            (err: unknown) => ({ plugin: call, error: err instanceof Error ? err.message : "The plugin did not work" }),
          )
          .then((reply: PluginDone) => void (child.connected && child.send(reply)));
      } else if ("progress" in news) item.progress = news.progress;
      else if ("done" in news) {
        made = true;
        this.convert(item).then(
          () => end(""),
          (err: unknown) => end(err instanceof Error ? err.message : "The file could not be made"),
        );
      }
      else if ("error" in news) end(news.error);
    });
    child.on("error", (err) => end(err.message));
    child.on("exit", (code) => {
      if (made) return;
      if (code === 3) this.broken = true;
      end(code === 3 ? "This server can't render audio" : "The export stopped early");
    });
  }
}
