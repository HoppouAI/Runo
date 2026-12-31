import { fontKey, fontSound, museFont, museSoundById } from "@runo/shared";
import { drumKits } from "./drums";
import { startFontVoice, startLater } from "./font-voice";
import { loadFont, readyFont, type LoadedFont } from "./fonts";
import { filterNode, gainNode } from "./fx-core";

type Osc = { wave: OscillatorType; semis?: number; cents?: number; gain?: number; pan?: number };
type Env = { a: number; d: number; s: number; r: number };
type Fm = { ratio: number; index: number; decay: number; sustain?: number; to?: number };

type Patch = {
  oscs?: Osc[];
  partials?: number[];
  fm?: Fm[];
  carrier?: number;
  pluck?: { bright: number; decay: number; body?: number };
  noise?: { gain: number; decay: number; frequency: number };
  env: Env;
  filter?: { type?: BiquadFilterType; cutoff: number; q?: number; amount?: number; decay?: number; track?: number; attack?: number };
  vibrato?: { rate: number; depth: number; delay: number };
  glide?: number;
  drop?: { semis: number; time: number };
  drive?: number;
  gain: number;
  transpose?: number;
};

export type Instrument = { id: string; name: string; category: string; patch?: Patch };
export type Voice = { stop: (time: number) => void; kill: () => void };

const silence: Voice = { stop: () => undefined, kill: () => undefined };

const saws = (cents: number[], pan = 0.6): Osc[] => cents.map((c, i) => ({ wave: "sawtooth", cents: c, gain: 1 / Math.sqrt(cents.length), pan: cents.length > 1 ? (i / (cents.length - 1)) * 2 * pan - pan : 0 }));
const keys = (d: number, r = 0.25): Env => ({ a: 0.003, d, s: 0, r });
const hold = (a: number, d: number, s: number, r: number): Env => ({ a, d, s, r });

const list = (category: string, items: [string, string, Patch][]): Instrument[] => items.map(([id, name, patch]) => ({ id, name, category, patch }));

export const instruments: Instrument[] = [
  ...list("Keys", [
    ["grand", "Studio Piano", { partials: [1, 0.55, 0.32, 0.2, 0.11, 0.09, 0.05, 0.04, 0.02], noise: { gain: 0.05, decay: 0.03, frequency: 2600 }, env: keys(2.6, 0.22), filter: { cutoff: 1400, amount: 3600, decay: 0.7, track: 0.6 }, gain: 0.5 }],
    ["felt", "Felt Piano", { partials: [1, 0.3, 0.12, 0.05, 0.02], noise: { gain: 0.09, decay: 0.05, frequency: 900 }, env: keys(2, 0.3), filter: { cutoff: 700, amount: 900, decay: 0.4, track: 0.5 }, gain: 0.62 }],
    ["tines", "Electric Piano", { carrier: 1, fm: [{ ratio: 14, index: 0.5, decay: 0.25 }, { ratio: 1, index: 0.8, decay: 1.4, sustain: 0.2 }], env: keys(2.4, 0.25), gain: 0.42 }],
    ["reeds", "Wurly Keys", { carrier: 1, fm: [{ ratio: 1, index: 1.6, decay: 0.6, sustain: 0.35 }, { ratio: 3, index: 0.3, decay: 0.2 }], env: keys(1.8, 0.2), drive: 0.06, gain: 0.36 }],
    ["glasskeys", "Glass Keys", { carrier: 1, fm: [{ ratio: 3.5, index: 1.4, decay: 0.9 }, { ratio: 7, index: 0.4, decay: 0.3 }], env: keys(2.8, 0.6), gain: 0.34 }],
    ["clavi", "Funky Clav", { oscs: [{ wave: "square" }, { wave: "sawtooth", cents: 6, gain: 0.5 }], env: keys(0.7, 0.05), filter: { type: "bandpass", cutoff: 1300, q: 1.2, amount: 2400, decay: 0.12, track: 0.7 }, gain: 0.5 }],
    ["harpsi", "Harpsichord", { pluck: { bright: 0.98, decay: 1.6 }, env: hold(0.001, 0.1, 1, 0.12), filter: { type: "highpass", cutoff: 300 }, gain: 0.55 }],
  ]),
  ...list("Bass", [
    ["sub", "Sub Bass", { oscs: [{ wave: "sine" }], env: hold(0.006, 0.2, 0.9, 0.09), gain: 0.75, transpose: -12 }],
    ["808", "808 Bass", { oscs: [{ wave: "sine" }], env: keys(2.2, 0.2), drop: { semis: 14, time: 0.045 }, drive: 0.1, gain: 0.75, transpose: -12 }],
    ["808dirty", "Dirty 808", { oscs: [{ wave: "sine" }], env: keys(2, 0.2), drop: { semis: 18, time: 0.05 }, drive: 0.55, filter: { cutoff: 2600 }, gain: 0.5, transpose: -12 }],
    ["finger", "Finger Bass", { pluck: { bright: 0.42, decay: 1.8, body: 0.5 }, env: hold(0.002, 0.1, 1, 0.08), filter: { cutoff: 1200, track: 0.3 }, gain: 0.95, transpose: -12 }],
    ["pick", "Pick Bass", { pluck: { bright: 0.8, decay: 1.6 }, env: hold(0.001, 0.1, 1, 0.07), filter: { cutoff: 2400, track: 0.3 }, drive: 0.05, gain: 0.8, transpose: -12 }],
    ["moogish", "Round Synth Bass", { oscs: [{ wave: "sawtooth" }, { wave: "square", semis: -12, gain: 0.6 }], env: hold(0.004, 0.3, 0.7, 0.09), filter: { cutoff: 180, q: 3, amount: 1500, decay: 0.22, track: 0.4 }, gain: 0.5 }],
    ["acid", "Acid Bass", { oscs: [{ wave: "sawtooth" }], env: hold(0.003, 0.25, 0.6, 0.05), filter: { cutoff: 220, q: 13, amount: 2800, decay: 0.18, track: 0.3 }, drive: 0.12, gain: 0.4 }],
    ["reese", "Wide Growl Bass", { oscs: saws([-22, -7, 9, 24], 0.4), env: hold(0.01, 0.2, 0.9, 0.12), filter: { cutoff: 700, q: 1, track: 0.3 }, gain: 0.5, transpose: -12 }],
  ]),
  ...list("Guitar", [
    ["nylon", "Nylon Guitar", { pluck: { bright: 0.5, decay: 2, body: 0.4 }, env: hold(0.001, 0.1, 1, 0.12), gain: 0.85 }],
    ["steel", "Steel Guitar", { pluck: { bright: 0.85, decay: 2.8, body: 0.3 }, env: hold(0.001, 0.1, 1, 0.12), gain: 0.72 }],
    ["cleangtr", "Clean Electric", { pluck: { bright: 0.68, decay: 3 }, env: hold(0.001, 0.1, 1, 0.1), filter: { cutoff: 4200 }, gain: 0.78 }],
    ["muted", "Muted Guitar", { pluck: { bright: 0.55, decay: 0.22 }, env: hold(0.001, 0.1, 1, 0.05), gain: 0.95 }],
    ["overdrive", "Overdriven Guitar", { pluck: { bright: 0.8, decay: 5 }, env: hold(0.001, 0.1, 1, 0.08), drive: 0.8, filter: { cutoff: 3600, q: 0.9 }, gain: 0.3 }],
    ["uke", "Ukulele", { pluck: { bright: 0.62, decay: 0.8, body: 0.6 }, env: hold(0.001, 0.1, 1, 0.1), gain: 0.85, transpose: 12 }],
  ]),
  ...list("Leads", [
    ["supersaw", "Super Saw", { oscs: saws([-28, -17, -8, 0, 8, 17, 28], 0.9), env: hold(0.008, 0.3, 0.85, 0.22), filter: { cutoff: 7000, track: 0.3 }, gain: 0.36 }],
    ["sawlead", "Saw Lead", { oscs: saws([-6, 6], 0.3), env: hold(0.005, 0.2, 0.8, 0.12), filter: { cutoff: 2600, q: 2, amount: 2600, decay: 0.3, track: 0.4 }, vibrato: { rate: 5.4, depth: 12, delay: 0.3 }, gain: 0.36 }],
    ["squarelead", "Square Lead", { oscs: [{ wave: "square" }], env: hold(0.004, 0.2, 0.75, 0.1), filter: { cutoff: 4500 }, vibrato: { rate: 5.2, depth: 14, delay: 0.25 }, gain: 0.28 }],
    ["chip", "Game Chip", { oscs: [{ wave: "square" }], env: hold(0.001, 0.08, 0.6, 0.03), gain: 0.26 }],
    ["whistle", "Whistle", { oscs: [{ wave: "sine" }], noise: { gain: 0.03, decay: 0.12, frequency: 3000 }, env: hold(0.05, 0.1, 0.9, 0.12), vibrato: { rate: 5, depth: 22, delay: 0.2 }, gain: 0.42 }],
    ["stab", "Pop Stab", { oscs: saws([-12, 0, 12], 0.7), env: keys(0.35, 0.12), filter: { cutoff: 900, q: 1.5, amount: 5200, decay: 0.16 }, gain: 0.5 }],
  ]),
  ...list("Pads", [
    ["warmpad", "Warm Pad", { oscs: saws([-14, -5, 5, 14], 0.9), env: hold(0.55, 0.8, 0.85, 1.1), filter: { cutoff: 900, q: 0.8, amount: 700, attack: 1.2, decay: 2, track: 0.4 }, gain: 0.4 }],
    ["airpad", "Air Pad", { oscs: [{ wave: "triangle", cents: -8, pan: -0.8 }, { wave: "triangle", cents: 8, pan: 0.8 }, { wave: "sine", semis: 12, gain: 0.4 }], env: hold(0.8, 1, 0.8, 1.6), gain: 0.36 }],
    ["synthstrings", "Synth Strings", { oscs: saws([-11, 0, 11], 0.8), env: hold(0.18, 0.4, 0.9, 0.45), filter: { cutoff: 3200, track: 0.4 }, vibrato: { rate: 5.1, depth: 7, delay: 0.35 }, gain: 0.32 }],
    ["darkpad", "Dark Pad", { oscs: [{ wave: "sawtooth", cents: -9, pan: -0.7 }, { wave: "sawtooth", cents: 9, pan: 0.7 }, { wave: "square", semis: -12, gain: 0.4 }], env: hold(0.9, 1, 0.9, 1.8), filter: { cutoff: 420, q: 1.2, track: 0.4 }, gain: 0.5 }],
    ["choir", "Choir Ahh", { oscs: saws([-13, -4, 5, 14], 0.8), env: hold(0.22, 0.4, 0.9, 0.5), filter: { type: "bandpass", cutoff: 850, q: 0.8 }, vibrato: { rate: 4.9, depth: 14, delay: 0.3 }, gain: 0.75 }],
  ]),
  ...list("Strings and Brass", [
    ["violin", "Solo Strings", { oscs: [{ wave: "sawtooth" }, { wave: "sawtooth", cents: 4, gain: 0.4 }], env: hold(0.09, 0.2, 0.9, 0.16), filter: { cutoff: 3000, q: 0.8, track: 0.5 }, vibrato: { rate: 5.6, depth: 20, delay: 0.22 }, gain: 0.3 }],
    ["pizz", "Pizzicato", { pluck: { bright: 0.4, decay: 0.32, body: 0.7 }, env: hold(0.001, 0.1, 1, 0.1), gain: 1 }],
    ["brass", "Brass Section", { oscs: saws([-9, 0, 9], 0.6), env: hold(0.045, 0.2, 0.85, 0.12), filter: { cutoff: 500, q: 0.9, amount: 3200, attack: 0.07, decay: 0.7, track: 0.5 }, gain: 0.42 }],
    ["trumpet", "Trumpet", { oscs: [{ wave: "sawtooth" }], env: hold(0.03, 0.15, 0.85, 0.08), filter: { cutoff: 800, q: 1.2, amount: 3000, attack: 0.05, decay: 0.8, track: 0.5 }, vibrato: { rate: 5.3, depth: 10, delay: 0.35 }, gain: 0.34 }],
    ["flute", "Flute", { partials: [1, 0.22, 0.09, 0.02], noise: { gain: 0.07, decay: 0.18, frequency: 2800 }, env: hold(0.06, 0.12, 0.9, 0.12), vibrato: { rate: 5, depth: 11, delay: 0.3 }, gain: 0.42 }],
  ]),
  ...list("Organs", [
    ["drawbar", "Drawbar Organ", { partials: [0.8, 1, 0.6, 0.5, 0, 0.25, 0, 0.3], env: hold(0.004, 0.05, 1, 0.05), vibrato: { rate: 6.4, depth: 6, delay: 0 }, transpose: -12, gain: 0.34 }],
    ["church", "Church Organ", { partials: [1, 0.7, 0.35, 0.6, 0.1, 0.25, 0.05, 0.4], env: hold(0.06, 0.1, 1, 0.35), transpose: -12, gain: 0.32 }],
    ["house", "House Organ", { carrier: 1, fm: [{ ratio: 2, index: 1.2, decay: 0.3, sustain: 0.3 }], env: hold(0.002, 0.3, 0.6, 0.08), gain: 0.42 }],
  ]),
  ...list("Bells and Mallets", [
    ["bells", "Bells", { carrier: 1, fm: [{ ratio: 3.51, index: 2.2, decay: 2.2 }], env: keys(3.5, 1.2), gain: 0.3 }],
    ["marimba", "Marimba", { partials: [1, 0, 0, 0.28], env: keys(0.55, 0.25), noise: { gain: 0.06, decay: 0.01, frequency: 1500 }, gain: 0.7 }],
    ["vibes", "Vibraphone", { partials: [1, 0, 0, 0.16], env: keys(3, 0.6), vibrato: { rate: 5, depth: 5, delay: 0 }, gain: 0.52 }],
    ["kalimba", "Kalimba", { carrier: 1, fm: [{ ratio: 5.4, index: 0.7, decay: 0.09 }], env: keys(1.1, 0.3), gain: 0.58 }],
    ["musicbox", "Music Box", { carrier: 1, fm: [{ ratio: 6.27, index: 0.6, decay: 0.3 }], env: keys(1.8, 0.8), transpose: 12, gain: 0.4 }],
  ]),
  ...drumKits.map(({ id, name }): Instrument => ({ id, name: `${name} Kit`, category: "Drum Kits" })),
];

const byId = new Map(instruments.map((i) => [i.id, i]));
export const instrumentById = (id: string): Instrument => byId.get(id) ?? museSoundById(id) ?? (instruments[0] as Instrument);

const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();
const strings = new Map<string, AudioBuffer>();
const noises = new Map<number, AudioBuffer>();

function periodicWave(ctx: BaseAudioContext, id: string, partials: number[]) {
  const cache = waves.get(ctx) ?? new Map<string, PeriodicWave>();
  waves.set(ctx, cache);
  const hit = cache.get(id);
  if (hit) return hit;
  const wave = ctx.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0, ...partials]));
  cache.set(id, wave);
  return wave;
}

function noiseBuffer(ctx: BaseAudioContext) {
  const hit = noises.get(ctx.sampleRate);
  if (hit) return hit;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noises.set(ctx.sampleRate, buffer);
  return buffer;
}

function stringBuffer(ctx: BaseAudioContext, frequency: number, spec: { bright: number; decay: number; body?: number }) {
  const key = `${ctx.sampleRate}:${frequency.toFixed(2)}:${spec.bright}:${spec.decay}`;
  const hit = strings.get(key);
  if (hit) return hit;
  const sr = ctx.sampleRate;
  const seconds = Math.min(6, spec.decay * 1.6 + 0.2);
  const buffer = ctx.createBuffer(1, Math.round(seconds * sr), sr);
  const out = buffer.getChannelData(0);
  const damp = Math.min(0.5, (1 - spec.bright) * 0.5 + 0.04);
  const exact = sr / frequency - damp;
  const size = Math.max(2, Math.floor(exact));
  const tuning = exact - size;
  const line = new Float32Array(size);
  let seed = 9001;
  let low = 0;
  for (let i = 0; i < size; i++) {
    seed = (seed * 16807) % 2147483647;
    const noise = (seed / 2147483647) * 2 - 1;
    low += (0.15 + spec.bright * 0.85) * (noise - low);
    line[i] = low;
  }
  const pick = Math.max(1, Math.floor(size * 0.17));
  const source = line.slice();
  for (let i = 0; i < size; i++) line[i] = (source[i] as number) - (source[(i + pick) % size] as number) * 0.7;
  const feedback = Math.pow(0.001, 1 / (frequency * spec.decay * 1.4));
  let at = 0;
  let previous = 0;
  let allpassIn = 0;
  let allpassOut = 0;
  const c = (1 - tuning) / (1 + tuning);
  for (let i = 0; i < out.length; i++) {
    const x = line[at] as number;
    out[i] = x;
    const averaged = (x * (1 - damp) + previous * damp) * feedback;
    previous = x;
    allpassOut = c * averaged + allpassIn - c * allpassOut;
    allpassIn = averaged;
    line[at] = allpassOut;
    at = (at + 1) % size;
  }
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const fade = Math.round(sr * 0.05);
  for (let i = 0; i < out.length; i++) out[i] = ((out[i] as number) / Math.max(0.01, peak)) * Math.min(1, (out.length - i) / fade);
  if (strings.size > 400) strings.clear();
  strings.set(key, buffer);
  return buffer;
}

export function startVoice(ctx: BaseAudioContext, out: AudioNode, id: string, pitch: number, velocity: number, time: number): Voice {
  const wanted = fontSound(id);
  if (wanted) {
    const { bank, program } = wanted;
    const key = fontKey(wanted);
    const font = readyFont(key);
    const play = (loaded: LoadedFont, at: number) => startFontVoice(ctx, out, loaded, bank, program, pitch, velocity, at);
    if (font) return play(font, time);
    if (wanted.id !== museFont) return silence;
    const coming = loadFont(key);
    return startLater(ctx, time, coming, (at) => play(readyFont(key) as LoadedFont, at));
  }
  const { patch } = instrumentById(id);
  if (!patch) return silence;
  const frequency = 440 * Math.pow(2, (pitch + (patch.transpose ?? 0) - 69) / 12);
  const sources: AudioScheduledSourceNode[] = [];
  const pitched: AudioParam[] = [];
  const mix = gainNode(ctx, 1);
  const add = (node: AudioScheduledSourceNode, gain: number, pan = 0, target: AudioNode = mix) => {
    const g = gainNode(ctx, gain);
    node.connect(g);
    if (pan !== 0) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(target);
    } else g.connect(target);
    sources.push(node);
    return g;
  };
  for (const o of patch.oscs ?? []) {
    const osc = ctx.createOscillator();
    osc.type = o.wave;
    osc.frequency.value = frequency * Math.pow(2, (o.semis ?? 0) / 12);
    osc.detune.value = o.cents ?? 0;
    if (patch.drop) {
      osc.frequency.setValueAtTime(osc.frequency.value * Math.pow(2, patch.drop.semis / 12), time);
      osc.frequency.exponentialRampToValueAtTime(frequency * Math.pow(2, (o.semis ?? 0) / 12), time + patch.drop.time);
    }
    pitched.push(osc.detune);
    add(osc, o.gain ?? 1, o.pan);
  }
  if (patch.partials) {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(periodicWave(ctx, id, patch.partials));
    osc.frequency.value = frequency;
    pitched.push(osc.detune);
    add(osc, 1);
  }
  if (patch.fm) {
    const carrier = ctx.createOscillator();
    carrier.frequency.value = frequency * (patch.carrier ?? 1);
    for (const f of patch.fm) {
      const mod = ctx.createOscillator();
      mod.frequency.value = frequency * f.ratio;
      const depth = f.index * frequency * f.ratio * (0.35 + velocity * 0.65);
      const g = gainNode(ctx, 0);
      g.gain.setValueAtTime(depth, time);
      g.gain.setTargetAtTime(depth * (f.sustain ?? 0), time, f.decay / 3);
      mod.connect(g).connect(carrier.frequency);
      sources.push(mod);
    }
    pitched.push(carrier.detune);
    add(carrier, 1);
  }
  if (patch.pluck) {
    const source = ctx.createBufferSource();
    source.buffer = stringBuffer(ctx, frequency, { ...patch.pluck, bright: patch.pluck.bright * (0.75 + velocity * 0.25) });
    add(source, 1);
    if (patch.pluck.body) {
      const echo = ctx.createBufferSource();
      echo.buffer = source.buffer;
      const body = filterNode(ctx, "bandpass", 210, 1.4);
      body.connect(mix);
      add(echo, patch.pluck.body * 1.6, 0, body);
    }
  }
  if (patch.noise) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.loop = true;
    const band = filterNode(ctx, "bandpass", patch.noise.frequency, 0.8);
    const g = add(source, 0, 0, mix);
    g.disconnect();
    g.connect(band).connect(mix);
    g.gain.setValueAtTime(patch.noise.gain * velocity * 3, time);
    g.gain.setTargetAtTime(0, time, patch.noise.decay);
  }
  if (patch.vibrato) {
    const osc = ctx.createOscillator();
    osc.frequency.value = patch.vibrato.rate;
    const depth = gainNode(ctx, 0);
    depth.gain.setValueAtTime(0, time);
    depth.gain.setTargetAtTime(patch.vibrato.depth, time + patch.vibrato.delay, 0.15);
    osc.connect(depth);
    for (const p of pitched) depth.connect(p);
    sources.push(osc);
  }
  let tail: AudioNode = mix;
  if (patch.drive) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve(patch.drive);
    shaper.oversample = "2x";
    tail.connect(shaper);
    tail = shaper;
  }
  if (patch.filter) {
    const f = patch.filter;
    const tracked = f.cutoff * Math.pow(frequency / 261.6, f.track ?? 0);
    const limit = ctx.sampleRate / 2 - 200;
    const base = Math.min(limit, tracked);
    const top = Math.min(limit, tracked + (f.amount ?? 0) * (0.3 + velocity * 0.7));
    const node = filterNode(ctx, f.type ?? "lowpass", base, f.q ?? 0.707);
    if (f.amount) {
      if (f.attack) {
        node.frequency.setValueAtTime(base, time);
        node.frequency.linearRampToValueAtTime(top, time + f.attack);
        node.frequency.setTargetAtTime(base + (top - base) * 0.5, time + f.attack, f.decay ?? 1);
      } else {
        node.frequency.setValueAtTime(top, time);
        node.frequency.setTargetAtTime(base, time, (f.decay ?? 0.3) / 2);
      }
    }
    tail.connect(node);
    tail = node;
  }
  const amp = gainNode(ctx, 0);
  const level = patch.gain * (0.15 + 0.85 * velocity * velocity);
  const { a, d, s, r } = patch.env;
  amp.gain.setValueAtTime(0, time);
  amp.gain.linearRampToValueAtTime(level, time + a);
  amp.gain.setTargetAtTime(level * s, time + a, d / 3);
  tail.connect(amp).connect(out);
  const block = 128 / ctx.sampleRate;
  const begin = patch.fm ? Math.max(ctx.currentTime, Math.floor(time / block) * block) : time;
  for (const source of sources) source.start(begin);
  if (s === 0) for (const source of sources) source.stop(time + a + d * 2.4 + r);
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    amp.disconnect();
  };
  const first = sources[0];
  if (first) first.onended = finish;
  return {
    stop: (at) => {
      const t = Math.max(at, time + a);
      amp.gain.cancelAndHoldAtTime?.(t);
      amp.gain.setTargetAtTime(0, t, r / 4);
      for (const source of sources) source.stop(t + r * 1.8);
    },
    kill: () => {
      for (const source of sources) {
        try {
          source.stop();
        } catch {
          continue;
        }
      }
      finish();
    },
  };
}

const drives = new Map<number, Float32Array<ArrayBuffer>>();
function driveCurve(amount: number) {
  const hit = drives.get(amount);
  if (hit) return hit;
  const curve = new Float32Array(new ArrayBuffer(2049 * 4));
  const k = 1 + amount * 24;
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * k);
  drives.set(amount, curve);
  return curve;
}
