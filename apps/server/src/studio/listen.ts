import { fork } from "node:child_process";
import { resolve } from "node:path";
import type { ListenJob, ListenNews } from "./listen-worker";

const worker = resolve(import.meta.dirname, "listen-worker.ts");
const maxMs = 5 * 60 * 1000;
const maxRunning = 2;
const maxKept = 200;

const kept = new Map<string, Promise<unknown>>();
const waiting: (() => void)[] = [];
let running = 0;

async function turn() {
  if (running < maxRunning) return void running++;
  await new Promise<void>((go) => waiting.push(go));
}

function passOn() {
  const next = waiting.shift();
  if (next) next();
  else running--;
}

async function run(job: ListenJob) {
  await turn();
  try {
    return await new Promise<unknown>((done, fail) => {
      const child = fork(worker, [], { cwd: resolve(import.meta.dirname, "../.."), execArgv: ["--import", import.meta.resolve("tsx"), "--no-warnings"], stdio: ["ignore", "ignore", "ignore", "ipc"], serialization: "advanced" });
      const timer = setTimeout(() => child.kill("SIGKILL"), maxMs);
      child.once("message", (news: ListenNews) => {
        if ("error" in news) fail(new Error(news.error));
        else done(news.result);
        child.kill("SIGKILL");
      });
      child.once("error", fail);
      child.once("exit", () => {
        clearTimeout(timer);
        fail(new Error("That audio could not be read"));
      });
      child.send(job);
    });
  } finally {
    passOn();
  }
}

export function listenTo<T>(job: ListenJob, keep = true): Promise<T> {
  const key = JSON.stringify(job);
  const hit = keep ? kept.get(key) : undefined;
  if (hit) return hit as Promise<T>;
  const work = run(job);
  if (keep) {
    kept.set(key, work);
    work.catch(() => kept.delete(key));
    if (kept.size > maxKept) kept.delete(kept.keys().next().value as string);
  }
  return work as Promise<T>;
}
