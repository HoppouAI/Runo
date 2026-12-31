import { worklet } from "./fx-core";
import { knownDelay, useInput } from "./recorder";

type Chunk = { frame: number; channels: Float32Array[] };
export type DelayResult = { heard: boolean[]; totalMs: number; delayMs: number };

export const clickCount = 5;
const spacing = 0.7;
const reach = 0.6;
const lead = 0.4;
const clickSeconds = 0.012;
const agree = 0.008;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function clickSound(rate: number) {
  const size = Math.round(clickSeconds * rate);
  return Float32Array.from({ length: size }, (_, i) => {
    const t = i / rate;
    return Math.sin(2 * Math.PI * (1000 * t + (4000 / (2 * clickSeconds)) * t * t)) * Math.sin((Math.PI * i) / size) ** 2;
  });
}

function match(data: Float32Array, click: Float32Array, from: number, count: number) {
  const out = new Float32Array(Math.max(0, count));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let k = 0; k < click.length; k++) sum += (data[from + i + k] ?? 0) * (click[k] as number);
    out[i] = Math.abs(sum);
  }
  return out;
}

export function findClicks(data: Float32Array, rate: number, starts: number[]) {
  const click = clickSound(rate);
  const room = match(data, click, Math.max(0, (starts[0] ?? 0) - Math.round(0.25 * rate)), Math.round(0.2 * rate));
  const noise = Math.sqrt(room.reduce((sum, x) => sum + x * x, 0) / Math.max(1, room.length));
  return starts.map((start) => {
    const found = match(data, click, start, Math.round(reach * rate));
    const peak = found.reduce((top, x) => Math.max(top, x), 0);
    if (peak < Math.max(0.004, noise * 8)) return null;
    let at = found.findIndex((x) => x >= peak * 0.6);
    const end = Math.min(found.length, at + Math.round(0.001 * rate));
    for (let i = at; i < end; i++) if ((found[i] as number) > (found[at] as number)) at = i;
    return at / rate;
  });
}

export async function testDelay({ ctx, source }: { ctx: AudioContext; source: AudioNode }, onClick: (count: number) => void, signal: AbortSignal): Promise<DelayResult> {
  const capture = worklet(ctx, "runo-capture", { numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
  const quiet = new GainNode(ctx, { gain: 0 });
  const chunks: Chunk[] = [];
  capture.port.onmessage = (e: MessageEvent<Chunk>) => chunks.push(e.data);
  source.connect(capture).connect(quiet).connect(ctx.destination);
  const rate = ctx.sampleRate;
  const click = new AudioBuffer({ length: Math.round(clickSeconds * rate), sampleRate: rate });
  click.copyToChannel(clickSound(rate), 0);
  const begin = ctx.currentTime + lead;
  const times = Array.from({ length: clickCount }, (_, i) => begin + i * spacing);
  const players = times.map((time) => {
    const node = new AudioBufferSourceNode(ctx, { buffer: click });
    node.connect(ctx.destination);
    node.start(time);
    return node;
  });
  try {
    for (const [i, time] of times.entries()) {
      await nap(Math.max(0, (time - ctx.currentTime) * 1000));
      signal.throwIfAborted();
      onClick(i + 1);
    }
    await nap((reach + 0.15) * 1000);
    signal.throwIfAborted();
  } finally {
    for (const node of players) node.disconnect();
    capture.port.postMessage("stop");
    source.disconnect(capture);
    capture.disconnect();
    quiet.disconnect();
  }
  const [first] = chunks;
  const last = chunks.at(-1);
  if (!first || !last) throw new Error("Nothing came in from the microphone");
  const data = new Float32Array(last.frame - first.frame + (last.channels[0]?.length ?? 0));
  for (const { frame, channels } of chunks) if (channels[0]) data.set(channels[0], frame - first.frame);
  const found = findClicks(data, rate, times.map((time) => Math.round(time * rate) - first.frame));
  const sorted = found.filter((x) => x !== null).sort((a, b) => a - b);
  if (sorted.length < 3) throw new Error("The clicks were not heard. Turn your speakers up and hold the microphone closer to them.");
  const middle = sorted[Math.floor(sorted.length / 2)] as number;
  const heard = found.map((x) => x !== null && Math.abs(x - middle) < agree);
  if (heard.filter(Boolean).length < 3) throw new Error("The clicks came back at different times. Make the room quieter and try again. Bluetooth headphones often do this too.");
  const delayMs = Math.round((middle - knownDelay()) * 1000);
  useInput.getState().change({ delayMs });
  return { heard, totalMs: Math.round(middle * 1000), delayMs };
}
