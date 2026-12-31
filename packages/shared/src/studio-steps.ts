type Step = { name: string; options?: unknown; values: Record<string, number> };
export type StepJob = { steps: Step[]; left: Float32Array; right: Float32Array };
export type StepDone = { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> } | { error: string };

type Param = { name: string; defaultValue?: number; minValue?: number; maxValue?: number };
type Processor = { process: (inputs: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>) => boolean };
export type ProcessorClass = { new (options: { processorOptions: unknown }): Processor; parameterDescriptors?: Param[] };

export const stepQuantum = 128;

export class StepBase {
  port = { postMessage: () => undefined, onmessage: null };
}

export function runStep(made: Map<string, ProcessorClass>, step: Step, from: Float32Array[], to: Float32Array[]) {
  const kind = made.get(step.name);
  if (!kind) throw new Error(`${step.name} is not a known effect`);
  const params = Object.fromEntries(
    (kind.parameterDescriptors ?? []).map((p) => [p.name, new Float32Array([Math.min(p.maxValue ?? Infinity, Math.max(p.minValue ?? -Infinity, step.values[p.name] ?? p.defaultValue ?? 0))])]),
  );
  const processor = new kind({ processorOptions: step.options });
  const size = from[0]?.length ?? 0;
  for (let at = 0; at < size; at += stepQuantum) processor.process([from.map((d) => d.subarray(at, at + stepQuantum))], [to.map((d) => d.subarray(at, at + stepQuantum))], params);
}

function run(made: Map<string, ProcessorClass>, { steps, left, right }: StepJob) {
  const size = Math.ceil(left.length / stepQuantum) * stepQuantum;
  let from = [left, right].map((data) => {
    const padded = new Float32Array(size);
    padded.set(data);
    return padded;
  });
  let to = from.map(() => new Float32Array(size));
  for (const step of steps) {
    runStep(made, step, from, to);
    [from, to] = [to, from];
    for (const data of to) data.fill(0);
  }
  const [l, r] = from.map((data) => data.slice(0, left.length)) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
  return { left: l, right: r };
}

export function runSteps(made: Map<string, ProcessorClass>, job: StepJob): StepDone {
  try {
    return run(made, job);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "An effect did not run" };
  }
}
