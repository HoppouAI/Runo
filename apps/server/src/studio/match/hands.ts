import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import type { Effects, HandDone, HandJob, HandNews, HandSetup, Tried } from "./hand";
import type { Stereo } from "./measure";
import type { Sung } from "./tuning";

export type { Tried };
type Work = { effects: Effects } | { voice: Stereo };
type Task = { job: HandJob; done: (done: HandDone) => void; fail: (err: Error) => void };

export function helpers(count: number) {
  const waiting: Task[] = [];
  const free: Worker[] = [];
  const going = new Map<number, Task>();
  let ended: Error | null = null;
  let last = 0;

  const next = () => {
    while (free.length && waiting.length) {
      const hand = free.pop() as Worker;
      const task = waiting.shift() as Task;
      going.set(task.job.id, task);
      hand.postMessage(task.job);
    }
  };
  const quit = (err: Error) => {
    if (ended) return;
    ended = err;
    for (const task of [...going.values(), ...waiting]) task.fail(err);
    all.forEach((hand) => void hand.terminate());
  };
  const all = Array.from({ length: count }, () => {
    const hand = new Worker(resolve(import.meta.dirname, "hand.ts"));
    hand.on("message", (news: HandNews) => {
      if ("free" in news) {
        free.push(hand);
        next();
        return;
      }
      const task = going.get(news.id);
      going.delete(news.id);
      if ("error" in news) task?.fail(new Error(news.error));
      else task?.done(news.done);
    });
    hand.on("error", (err) => quit(err instanceof Error ? err : new Error("The effects could not be tried")));
    return hand;
  });
  const give = (work: Work) =>
    new Promise<HandDone>((done, fail) => {
      if (ended) return fail(ended);
      waiting.push({ job: { id: ++last, ...work }, done, fail });
      next();
    });

  return {
    ready: (setup: HandSetup) => all.forEach((hand) => hand.postMessage(setup)),
    attempt: async (effects: Effects) => (await give({ effects })) as Tried,
    sung: async (voice: Stereo) => ((await give({ voice })) as { sung: Sung | null }).sung,
    stop: () => quit(new Error("Stopped")),
  };
}
