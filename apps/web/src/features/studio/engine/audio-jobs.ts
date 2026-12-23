import type { AudioDone, AudioJob, AudioWork } from "./stretch-worker";

type Task = { make: () => AudioWork | null; resolve: (done: AudioDone) => void; reject: (err: Error) => void };

export class Outdated extends Error {}

const most = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
const idle: Worker[] = [];
const waiting: Task[] = [];
let made = 0;
let ids = 0;

const buffers = (work: AudioWork) => work.channels.map((c) => c.buffer);

function next() {
  while (waiting.length > 0) {
    const worker = idle.pop() ?? (made < most ? start() : null);
    if (!worker) return;
    run(worker);
  }
}

function start() {
  made++;
  return new Worker(new URL("./stretch-worker.ts", import.meta.url), { type: "module" });
}

function run(worker: Worker) {
  for (let task = waiting.pop(); task; task = waiting.pop()) {
    const { resolve, reject } = task;
    const work = task.make();
    if (!work) {
      reject(new Outdated("Replaced by a newer change"));
      continue;
    }
    const job: AudioJob = { ...work, id: ++ids };
    worker.onmessage = (e: MessageEvent<AudioDone>) => {
      idle.push(worker);
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data);
      next();
    };
    worker.onerror = () => {
      worker.terminate();
      made--;
      reject(new Error("The audio could not be processed"));
      next();
    };
    worker.postMessage(job, buffers(work));
    return;
  }
  idle.push(worker);
}

export function audioJob(make: () => AudioWork | null) {
  return new Promise<AudioDone>((resolve, reject) => {
    waiting.push({ make, resolve, reject });
    next();
  });
}
