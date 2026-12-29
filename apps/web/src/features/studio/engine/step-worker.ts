import { runSteps, StepBase, type ProcessorClass, type StepJob } from "@runo/shared";

export type StepOrder = { files: string[]; sampleRate: number; job: StepJob };

const made = new Map<string, ProcessorClass>();
let loading: Promise<void> | null = null;

async function load({ files, sampleRate }: StepOrder) {
  Object.assign(globalThis, { AudioWorkletProcessor: StepBase, registerProcessor: (name: string, kind: ProcessorClass) => made.set(name, kind), sampleRate, currentFrame: 0, currentTime: 0 });
  for (const file of files) await import(/* @vite-ignore */ file);
}

self.onmessage = async (e: MessageEvent<StepOrder>) => {
  const post = (self as unknown as Worker).postMessage.bind(self);
  try {
    await (loading ??= load(e.data));
    const done = runSteps(made, e.data.job);
    post(done, "error" in done ? [] : [done.left.buffer, done.right.buffer]);
  } catch {
    post({ error: "The effects could not be loaded" }, []);
  }
};
