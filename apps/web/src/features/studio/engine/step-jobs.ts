import type { StepDone, StepJob } from "@runo/shared";
import type { StepRunner } from "./direct";
import type { StepOrder } from "./step-worker";

type Task = { job: StepJob; resolve: (done: { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> }) => void; reject: (err: Error) => void };

export const stepLanes = () => Math.max(1, Math.min(6, Math.floor((navigator.hardwareConcurrency || 4) / 2)));

export function stepWorkers(paths: string[], sampleRate: number): StepRunner {
  const files = paths.map((path) => new URL(path, location.href).href);
  const idle: Worker[] = [];
  const waiting: Task[] = [];
  let made = 0;

  const start = () => {
    made++;
    return new Worker(new URL("./step-worker.ts", import.meta.url), { type: "module" });
  };

  const next = () => {
    const task = waiting[0];
    const worker = task && (idle.pop() ?? (made < stepLanes() ? start() : null));
    if (!task || !worker) return;
    waiting.shift();
    worker.onmessage = ({ data }: MessageEvent<StepDone>) => {
      idle.push(worker);
      if ("error" in data) task.reject(new Error(data.error));
      else task.resolve(data);
      next();
    };
    worker.onerror = () => {
      worker.terminate();
      made--;
      task.reject(new Error("The effects could not be loaded"));
      next();
    };
    const { job } = task;
    worker.postMessage({ files, sampleRate, job } satisfies StepOrder, [job.left.buffer as ArrayBuffer, job.right.buffer as ArrayBuffer]);
  };

  return async (steps, audio) => {
    const job = { steps, left: audio.getChannelData(0).slice(), right: audio.getChannelData(audio.numberOfChannels > 1 ? 1 : 0).slice() };
    const { left, right } = await new Promise<Parameters<Task["resolve"]>[0]>((resolve, reject) => {
      waiting.push({ job, resolve, reject });
      next();
    });
    const out = new AudioBuffer({ numberOfChannels: 2, length: Math.max(1, left.length), sampleRate: audio.sampleRate });
    out.copyToChannel(left, 0);
    out.copyToChannel(right, 1);
    return out;
  };
}
