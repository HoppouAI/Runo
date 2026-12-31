import { fork, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import type { StudioMatchState } from "@runo/shared";
import { newId } from "../../db/database";
import { letGo } from "./ears";
import type { MatchFiles } from "./run";
import type { MatchNews } from "./worker";

type Match = StudioMatchState & { userId: string; job: MatchFiles | null; child: ChildProcess | null; endedAt: number };

const maxPerUser = 2;
const keepMs = 30 * 60 * 1000;
const maxMs = 10 * 60 * 1000;
const worker = resolve(import.meta.dirname, "worker.ts");

let shared: StudioMatches | null = null;
export const studioMatches = () => (shared ??= new StudioMatches());

class StudioMatches {
  private items = new Map<string, Match>();
  private going = false;

  constructor() {
    setInterval(() => {
      for (const item of this.items.values()) if (item.endedAt && Date.now() - item.endedAt > keepMs) this.items.delete(item.id);
    }, 60 * 1000).unref();
  }

  busy(userId: string) {
    return [...this.items.values()].filter((m) => m.userId === userId && !m.endedAt).length >= maxPerUser;
  }

  start(userId: string, job: MatchFiles) {
    const item: Match = { id: newId(), userId, job, child: null, endedAt: 0, stage: "waiting", doing: "", progress: 0, error: "", result: null };
    this.items.set(item.id, item);
    this.next();
    return this.stateOf(item);
  }

  private stateOf = ({ id, stage, doing, progress, error, result }: Match): StudioMatchState => ({ id, stage, doing, progress, error, result });

  state(id: string, userId: string) {
    const item = this.items.get(id);
    return item?.userId === userId ? this.stateOf(item) : null;
  }

  drop(id: string, userId: string) {
    const item = this.items.get(id);
    if (item?.userId !== userId) return;
    this.items.delete(id);
    if (item.child) item.child.kill("SIGKILL");
    else this.next();
  }

  private next() {
    const items = [...this.items.values()];
    const first = items.find((m) => m.stage === "waiting");
    if (first && !this.going) this.run(first);
  }

  private run(item: Match) {
    const engine = item.job?.engine ?? "";
    this.going = true;
    const child = fork(worker, [], { cwd: resolve(import.meta.dirname, "../../.."), execArgv: ["--import", import.meta.resolve("tsx"), "--no-warnings"], stdio: ["ignore", "ignore", "pipe", "ipc"], serialization: "advanced" });
    item.stage = "running";
    item.child = child;
    let noise = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), maxMs);
    const end = (done: Partial<Match>) => {
      if (item.endedAt) return;
      clearTimeout(timer);
      Object.assign(item, { ...done, endedAt: Date.now(), child: null, job: null });
      if (child.exitCode === null) child.kill("SIGKILL");
      if (this.items.has(item.id) && (item.error || noise)) console.error(`matching effects ${item.error ? `failed: ${item.error}` : "worked, but"}${noise ? `\n${noise.slice(-2000)}` : ""}`);
      void (engine && !item.result ? letGo(engine) : Promise.resolve()).finally(() => {
        this.going = false;
        this.next();
      });
    };
    child.stderr?.on("data", (d: Buffer) => {
      noise = (noise + d.toString("utf8")).slice(-4000);
    });
    child.on("message", (news: MatchNews) => {
      if ("ready" in news && item.job) child.send(item.job);
      else if ("doing" in news) Object.assign(item, { doing: news.doing, progress: news.progress });
      else if ("result" in news) end({ stage: "done", progress: 1, result: news.result });
      else if ("error" in news) end({ stage: "failed", error: news.error });
    });
    child.on("error", (err) => end({ stage: "failed", error: err.message }));
    child.on("exit", () => end({ stage: "failed", error: "The matching stopped early" }));
  }
}
