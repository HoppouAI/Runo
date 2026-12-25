import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";

export type StepJob = { steps: { name: string; options?: unknown; values: Record<string, number> }[]; left: Float32Array; right: Float32Array };
export type StepDone = { left: Float32Array; right: Float32Array } | { error: string };
export type StepSetup = { files: string[]; sampleRate: number };

type Param = { name: string; defaultValue?: number; minValue?: number; maxValue?: number };
type Processor = { process: (inputs: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>) => boolean };
type ProcessorClass = { new (options: { processorOptions: unknown }): Processor; parameterDescriptors?: Param[] };

const quantum = 128;
const { files, sampleRate } = workerData as StepSetup;
const made = new Map<string, ProcessorClass>();

class Base {
  port = { postMessage: () => undefined, onmessage: null };
}

for (const file of files) {
  const start = new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", "currentFrame", "currentTime", readFileSync(file, "utf8")) as (...args: unknown[]) => void;
  start(Base, (name: string, kind: ProcessorClass) => made.set(name, kind), sampleRate, 0, 0);
}

function run({ steps, left, right }: StepJob) {
  const size = Math.ceil(left.length / quantum) * quantum;
  let from = [left, right].map((data) => {
    const padded = new Float32Array(size);
    padded.set(data);
    return padded;
  });
  let to = from.map(() => new Float32Array(size));
  for (const step of steps) {
    const kind = made.get(step.name);
    if (!kind) throw new Error(`${step.name} is not a known effect`);
    const params = Object.fromEntries(
      (kind.parameterDescriptors ?? []).map((p) => [p.name, new Float32Array([Math.min(p.maxValue ?? Infinity, Math.max(p.minValue ?? -Infinity, step.values[p.name] ?? p.defaultValue ?? 0))])]),
    );
    const processor = new kind({ processorOptions: step.options });
    for (let at = 0; at < size; at += quantum) processor.process([from.map((d) => d.subarray(at, at + quantum))], [to.map((d) => d.subarray(at, at + quantum))], params);
    [from, to] = [to, from];
    for (const data of to) data.fill(0);
  }
  const [l, r] = from.map((data) => data.slice(0, left.length)) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
  return { left: l, right: r };
}

parentPort?.on("message", (job: StepJob) => {
  try {
    const done = run(job);
    parentPort?.postMessage(done satisfies StepDone, [done.left.buffer, done.right.buffer]);
  } catch (err) {
    parentPort?.postMessage({ error: err instanceof Error ? err.message : "An effect did not run" } satisfies StepDone);
  }
});
