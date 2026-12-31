import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import type { HandJob, HandNews, HandSetup } from "./hand";
import type { Sound } from "./measure";
import type { Vectors } from "./search";

export type Tried = { sound: Sound; vectors: Vectors | null };
type Task = { effects: HandJob; done: (tried: Tried) => void; fail: (err: Error) => void };

export function helpers(setup: HandSetup, count: number) {
  const waiting: Task[] = [];
  const free: Worker[] = [];
  const busy = new Map<Worker, Task>();
  let ended: Error | null = null;

  const next = () => {
    while (free.length && waiting.length) {
      const hand = free.pop() as Worker;
      const task = waiting.shift() as Task;
      busy.set(hand, task);
      hand.postMessage(task.effects);
    }
  };
  const quit = (err: Error) => {
    if (ended) return;
    ended = err;
    for (const task of [...busy.values(), ...waiting]) task.fail(err);
    all.forEach((hand) => void hand.terminate());
  };
  const all = Array.from({ length: count }, () => {
    const hand = new Worker(resolve(import.meta.dirname, "hand.ts"), { workerData: setup });
    hand.on("message", (news: HandNews) => {
      const task = busy.get(hand);
      busy.delete(hand);
      free.push(hand);
      if ("error" in news) task?.fail(new Error(news.error));
      else task?.done(news);
      next();
    });
    hand.on("error", (err) => quit(err instanceof Error ? err : new Error("The effects could not be tried")));
    return hand;
  });
  free.push(...all);

  return {
    attempt: (effects: HandJob) =>
      new Promise<Tried>((done, fail) => {
        if (ended) return fail(ended);
        waiting.push({ effects, done, fail });
        next();
      }),
    stop: () => quit(new Error("Stopped")),
  };
}
