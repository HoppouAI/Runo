import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";
import { runSteps, StepBase, type ProcessorClass, type StepJob } from "@runo/shared";

export type StepSetup = { files: string[]; sampleRate: number };

const { files, sampleRate } = workerData as StepSetup;
const made = new Map<string, ProcessorClass>();

for (const file of files) {
  const start = new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", "currentFrame", "currentTime", readFileSync(file, "utf8")) as (...args: unknown[]) => void;
  start(StepBase, (name: string, kind: ProcessorClass) => made.set(name, kind), sampleRate, 0, 0);
}

parentPort?.on("message", (job: StepJob) => {
  const done = runSteps(made, job);
  parentPort?.postMessage(done, "error" in done ? [] : [done.left.buffer, done.right.buffer]);
});
