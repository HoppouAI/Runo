import { fork, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { StudioExportPart, StudioExportRequest, StudioExportState } from "@runo/shared";
import { config, paths } from "../config";
import { newId } from "../db/database";
import type { RenderJob, RenderNews } from "./render-worker";

type Export = StudioExportState & { userId: string; dir: string; parts: StudioExportPart[]; job: RenderJob | null; child: ChildProcess | null; endedAt: number };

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

  start(userId: string, { doc, parts }: StudioExportRequest, assets: Record<string, string>): StudioExportState {
    const id = newId();
    const dir = resolve(root, id);
    mkdirSync(dir, { recursive: true });
    const job = { doc, parts, assets, files: parts.map((_, i) => resolve(dir, `${i}.wav`)) };
    const item: Export = { id, userId, dir, parts, job, stage: "waiting", progress: 0, error: "", child: null, endedAt: 0 };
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
    return item?.stage === "done" && part ? { path: resolve(item.dir, `${index}.wav`), name: `${part.name}.wav` } : null;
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

  private run(item: Export) {
    const child = fork(worker, [], { cwd: resolve(import.meta.dirname, "../.."), execArgv: ["--import", import.meta.resolve("tsx"), "--no-warnings"], stdio: ["ignore", "ignore", "pipe", "ipc"], serialization: "advanced" });
    item.stage = "running";
    item.child = child;
    let noise = "";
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
      else if ("progress" in news) item.progress = news.progress;
      else if ("done" in news) end("");
      else if ("error" in news) end(news.error);
    });
    child.on("error", (err) => end(err.message));
    child.on("exit", (code) => {
      if (code === 3) this.broken = true;
      end(code === 3 ? "This server can't render audio" : "The export stopped early");
    });
  }
}
