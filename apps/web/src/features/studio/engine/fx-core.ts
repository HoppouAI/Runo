import { StandIn, StandInContext } from "./direct";
import type { Follow } from "./follow-notes";

export type FxParam = {
  key: string;
  label: string;
  min: number;
  max: number;
  value: number;
  unit?: "dB" | "Hz" | "ms" | "%" | "st" | ":1" | "s" | "x";
  log?: boolean;
  options?: string[];
  texts?: string[];
  suffix?: string;
  toggle?: boolean;
  step?: number;
};

export type FxEnv = { ctx: BaseAudioContext; bpm: () => number; key: () => { root: number; mask: number } };
export type FxValues = Record<string, number>;

export type FxNode = {
  input: AudioNode;
  output: AudioNode;
  update: (values: FxValues, now: number | null) => void;
  sync?: (time: number, beat: number) => void;
  stop?: () => void;
  cue?: AudioParam;
  cued?: boolean;
  follows?: AudioParam[];
};

export type FxCategory = "Voice" | "Hyperpop and Glitch" | "One Knob" | "Clean Up" | "Dynamics" | "EQ" | "Amp and Distortion" | "Delay" | "Reverb" | "Modulation" | "Pitch" | "Rhythmic" | "Utility" | "VST Plugins";

export type FxDef = {
  type: string;
  name: string;
  blurb: string;
  words?: string;
  category: FxCategory;
  instrument?: boolean;
  params: FxParam[];
  lag?: (values: FxValues) => number;
  cue?: { key: string; on: string; off: string; seconds: (values: FxValues, bpm: number) => number };
  wide?: boolean;
  source?: { label: string; none: string; notes?: boolean; picked?: FxValues; cleared?: FxValues };
  follow?: Follow;
  build: (env: FxEnv) => FxNode;
};

export const limiterLag = 0.003;
export const quantum = 128;
let shaping = 0;
let looping = 0;
let measured: Promise<unknown> | null = null;
export const shaperLag = () => shaping;
export const loopLag = () => looping;

async function clickLag(wire: (ctx: BaseAudioContext, source: AudioNode) => AudioNode, expected: number) {
  const ctx = new OfflineAudioContext(1, 4096, 48000);
  const source = ctx.createBufferSource();
  const click = ctx.createBuffer(1, 4096, 48000);
  click.getChannelData(0)[256] = 0.5;
  source.buffer = click;
  wire(ctx, source).connect(ctx.destination);
  source.start();
  const heard = (await ctx.startRendering()).getChannelData(0);
  const first = 256 + expected;
  let peak = first;
  for (let i = first; i < heard.length; i++) if (Math.abs(heard[i] as number) > Math.abs(heard[peak] as number)) peak = i;
  return peak - first;
}

const measureLoop = () =>
  clickLag((ctx, source) => {
    const line = ctx.createDelay(0.1);
    line.delayTime.value = 960 / 48000;
    source.connect(line).connect(gainNode(ctx, 0.5)).connect(line);
    return line;
  }, 1900);

const measureShaper = () =>
  clickLag((ctx, source) => {
    const shaper = ctx.createWaveShaper();
    shaper.oversample = "4x";
    shaper.curve = new Float32Array([-1, 0, 1]);
    return source.connect(shaper);
  }, 0);

export const measureLags = () =>
  (measured ??= Promise.all([measureShaper(), measureLoop()]).then(([shaper, loop]) => {
    shaping = shaper / 48000;
    looping = Math.max(0, loop - 20);
  }));

export const divisions = ["1/16", "1/8T", "1/8", "1/8D", "1/4", "1/4D", "1/2", "1 bar"];
const divisionBeats = [0.25, 1 / 3, 0.5, 0.75, 1, 1.5, 2, 4];
export const divisionSeconds = (index: number, bpm: number) => ((divisionBeats[Math.round(index)] ?? 1) * 60) / bpm;
export const divisionLength = (index: number) => divisionBeats[Math.round(index)] ?? 1;

export const pct = (key: string, label: string, value: number): FxParam => ({ key, label, min: 0, max: 100, value, unit: "%" });
export const hz = (key: string, label: string, min: number, max: number, value: number): FxParam => ({ key, label, min, max, value, unit: "Hz", log: true });
export const decibels = (key: string, label: string, min: number, max: number, value: number): FxParam => ({ key, label, min, max, value, unit: "dB" });
export const choice = (key: string, label: string, options: string[], value: number): FxParam => ({ key, label, min: 0, max: options.length - 1, value, options });

export function setParam(param: AudioParam, value: number, now: number | null) {
  const v = Math.min(param.maxValue, Math.max(param.minValue, value));
  if (now === null) param.value = v;
  else param.setTargetAtTime(v, now, 0.012);
}

export const gainNode = (ctx: BaseAudioContext, value = 1) => {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
};

export function filterNode(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.707, gain = 0) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = Math.min(frequency, ctx.sampleRate / 2 - 100);
  node.Q.value = q;
  node.gain.value = gain;
  return node;
}

let workers: AudioWorkletNode[] = [];

export function worklet(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
  if (ctx instanceof StandInContext) return new StandIn(name) as unknown as AudioWorkletNode;
  const node = new AudioWorkletNode(ctx, name, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], ...options });
  workers.push(node);
  return node;
}

export function withWorkers<T>(build: () => T) {
  workers = [];
  const made = build();
  const used = workers;
  workers = [];
  return { made, used };
}

export function endWorker(node: AudioWorkletNode) {
  node.disconnect();
  node.port.postMessage("stop");
}

export function workletParam(node: AudioWorkletNode, name: string, value: number, now: number | null) {
  const param = node.parameters.get(name);
  if (param) setParam(param, value, now);
}

export function chain(...nodes: AudioNode[]) {
  nodes.reduce((a, b) => {
    a.connect(b);
    return b;
  });
  return { input: nodes[0] as AudioNode, output: nodes[nodes.length - 1] as AudioNode };
}

export function dryWet(ctx: BaseAudioContext, wetIn: AudioNode, wetOut: AudioNode, late = 0) {
  const input = gainNode(ctx);
  const output = gainNode(ctx);
  const dry = gainNode(ctx);
  const wet = gainNode(ctx);
  if (late > 0) {
    const wait = ctx.createDelay(0.1);
    wait.delayTime.value = late;
    input.connect(wait).connect(dry).connect(output);
  } else input.connect(dry).connect(output);
  input.connect(wetIn);
  wetOut.connect(wet).connect(output);
  return {
    input,
    output,
    mix: (amount: number, now: number | null) => {
      setParam(dry.gain, Math.cos((amount * Math.PI) / 2), now);
      setParam(wet.gain, Math.sin((amount * Math.PI) / 2), now);
    },
    send: (amount: number, now: number | null) => {
      setParam(dry.gain, 1, now);
      setParam(wet.gain, amount, now);
    },
  };
}

export type Wave = "tanh" | "soft" | "roomy" | "hard" | "tube" | "fuzz" | "fold";
export const headroom = 4;
const curves = new Map<string, Float32Array<ArrayBuffer>>();

export function shaperCurve(kind: Wave, drive: number) {
  const key = `${kind}:${drive.toFixed(2)}`;
  const hit = curves.get(key);
  if (hit) return hit;
  const size = 4097;
  const curve = new Float32Array(new ArrayBuffer(size * 4));
  const k = 1 + drive * 30;
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const v = x * k;
    if (kind === "tanh") curve[i] = Math.tanh(v) / Math.tanh(k);
    else if (kind === "soft") curve[i] = Math.tanh(v) / k;
    else if (kind === "roomy") {
      const push = Math.max(0.001, (1 + drive * 3.6) * Math.min(1, drive / 0.15)) * headroom;
      curve[i] = Math.tanh(x * push) / push;
    }
    else if (kind === "hard") curve[i] = Math.max(-1, Math.min(1, v));
    else if (kind === "tube") curve[i] = v >= 0 ? 1 - Math.exp(-v) : -0.8 * (1 - Math.exp(v * 0.8));
    else if (kind === "fuzz") curve[i] = Math.sign(x) * (1 - Math.exp(-Math.abs(v) * 2.5));
    else curve[i] = Math.sin(v * 0.6);
  }
  if (curves.size > 400) curves.clear();
  curves.set(key, curve);
  return curve;
}

const impulses = new Map<string, AudioBuffer>();

export function impulse(ctx: BaseAudioContext, seconds: number, tone: number, spread = 1, early = true) {
  const length = Math.max(0.1, Math.round(seconds * 10) / 10);
  const bright = Math.round(tone * 20) / 20;
  const key = `${ctx.sampleRate}:${length}:${bright}:${spread}:${early}`;
  const hit = impulses.get(key);
  if (hit) return hit;
  const frames = Math.round(length * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, frames, ctx.sampleRate);
  let seed = 22222;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  const shared = new Float32Array(frames).map(random);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let low = 0;
    let energy = 0;
    for (let i = 0; i < frames; i++) {
      const t = i / frames;
      const cutoff = 0.04 + bright * 0.9 * Math.pow(1 - t, 1.5);
      const noise = random() * spread + (shared[i] as number) * (1 - spread);
      low += cutoff * (noise - low);
      const attack = Math.min(1, i / (ctx.sampleRate * 0.004));
      data[i] = low * attack * Math.pow(10, -3 * t);
      energy += (data[i] as number) ** 2;
    }
    if (early) {
      for (const [ms, level] of [[7, 0.5], [13, 0.42], [19, 0.36], [29, 0.3], [41, 0.22]] as const) {
        const at = Math.round(((ms + c * 1.7) / 1000) * ctx.sampleRate);
        if (at < frames) data[at] = (data[at] as number) + level * Math.sqrt(energy) * 0.18;
      }
    }
    const scale = 1 / Math.sqrt(energy);
    for (let i = 0; i < frames; i++) data[i] = (data[i] as number) * scale;
  }
  if (impulses.size > 60) impulses.clear();
  impulses.set(key, buffer);
  return buffer;
}

export function convolver(ctx: BaseAudioContext) {
  const node = ctx.createConvolver();
  node.normalize = false;
  return node;
}

export function lfo(ctx: BaseAudioContext, type: OscillatorType, target: AudioParam) {
  const osc = ctx.createOscillator();
  const depth = gainNode(ctx, 0);
  osc.type = type;
  osc.connect(depth).connect(target);
  osc.start();
  return { rate: osc.frequency, depth: depth.gain, stop: () => osc.stop() };
}

const shapeSize = 2048;

export function syncedShape(env: FxEnv, targets: { param: AudioParam; scale?: number }[], shape: (phase: number) => number) {
  const { ctx } = env;
  const buffer = ctx.createBuffer(1, shapeSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < shapeSize; i++) data[i] = shape(i / shapeSize);
  const depth = gainNode(ctx, 0);
  for (const t of targets) depth.connect(t.scale === undefined ? gainNode(ctx, 1) : gainNode(ctx, t.scale)).connect(t.param);
  let source: AudioBufferSourceNode | null = null;
  let beats = 1;
  const rate = () => shapeSize / (ctx.sampleRate * beats * (60 / env.bpm()));
  return {
    depth: depth.gain,
    setBeats: (value: number) => {
      beats = value;
      if (source) source.playbackRate.value = rate();
    },
    sync: (time: number, beat: number) => {
      source?.stop(time);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rate();
      source.connect(depth);
      source.start(time, ((beat / beats) % 1) * (shapeSize / ctx.sampleRate));
    },
    stop: () => {
      source?.stop();
      source = null;
    },
  };
}
