import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import type { StepDone, StepJob } from "@runo/shared";
import type { StepSetup } from "./step-thread";

type Task = { job: StepJob; resolve: (done: { left: Float32Array; right: Float32Array }) => void; reject: (err: Error) => void };

export function stepPool(setup: StepSetup, most: number) {
  const idle: Worker[] = [];
  const waiting: Task[] = [];
  let made = 0;

  const start = () => {
    made++;
    return new Worker(resolve(import.meta.dirname, "step-thread.ts"), { workerData: setup });
  };

  const next = () => {
    const task = waiting[0];
    const worker = task && (idle.pop() ?? (made < most ? start() : null));
    if (!task || !worker) return;
    waiting.shift();
    const heard = (done: StepDone) => {
      worker.off("error", failed);
      idle.push(worker);
      if ("error" in done) task.reject(new Error(done.error));
      else task.resolve(done);
      next();
    };
    const failed = (err: unknown) => {
      worker.off("message", heard);
      made--;
      task.reject(err instanceof Error ? err : new Error("An effect did not run"));
      next();
    };
    worker.once("message", heard);
    worker.once("error", failed);
    worker.postMessage(task.job, [task.job.left.buffer as ArrayBuffer, task.job.right.buffer as ArrayBuffer]);
  };

  return (job: StepJob) =>
    new Promise<{ left: Float32Array; right: Float32Array }>((resolve, reject) => {
      waiting.push({ job, resolve, reject });
      next();
    });
}
