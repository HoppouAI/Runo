import type { StudioPattern } from "@runo/shared";

export const drumRows = [
  { key: "crash", label: "Crash" },
  { key: "perc", label: "Perc" },
  { key: "open", label: "Open Hat" },
  { key: "hat", label: "Closed Hat" },
  { key: "tom", label: "Tom" },
  { key: "clap", label: "Clap" },
  { key: "snare", label: "Snare" },
  { key: "kick", label: "Kick" },
] as const;
export type DrumKey = (typeof drumRows)[number]["key"];

type Kit = {
  id: string;
  name: string;
  kick: { from: number; to: number; drop: number; decay: number; click: number; drive: number };
  snare: { tone: number; toneDecay: number; decay: number; noise: number; bright: number };
  hat: { decay: number; open: number; pitch: number; metal: number };
  clap: { decay: number; tone: number };
  tom: { from: number; to: number; decay: number };
  perc: { kind: "rim" | "cowbell" | "shaker" | "block"; pitch: number; decay: number };
  crash: number;
  crush?: number;
};

export const drumKits: Kit[] = [
  { id: "kit-boom", name: "Boom", kick: { from: 160, to: 46, drop: 0.05, decay: 0.55, click: 0.3, drive: 1.6 }, snare: { tone: 190, toneDecay: 0.1, decay: 0.2, noise: 0.8, bright: 0.6 }, hat: { decay: 0.045, open: 0.32, pitch: 1, metal: 0.6 }, clap: { decay: 0.18, tone: 1300 }, tom: { from: 180, to: 90, decay: 0.35 }, perc: { kind: "cowbell", pitch: 560, decay: 0.25 }, crash: 1.4 },
  { id: "kit-trap", name: "Trap", kick: { from: 210, to: 41, drop: 0.045, decay: 0.95, click: 0.45, drive: 2.4 }, snare: { tone: 220, toneDecay: 0.07, decay: 0.17, noise: 1, bright: 0.85 }, hat: { decay: 0.028, open: 0.22, pitch: 1.25, metal: 0.75 }, clap: { decay: 0.2, tone: 1600 }, tom: { from: 150, to: 60, decay: 0.5 }, perc: { kind: "rim", pitch: 1700, decay: 0.05 }, crash: 1.6 },
  { id: "kit-house", name: "House", kick: { from: 260, to: 52, drop: 0.03, decay: 0.34, click: 0.6, drive: 2 }, snare: { tone: 200, toneDecay: 0.06, decay: 0.15, noise: 0.9, bright: 0.7 }, hat: { decay: 0.05, open: 0.28, pitch: 1.05, metal: 0.55 }, clap: { decay: 0.24, tone: 1200 }, tom: { from: 220, to: 120, decay: 0.2 }, perc: { kind: "shaker", pitch: 1, decay: 0.07 }, crash: 1.5 },
  { id: "kit-band", name: "Live Band", kick: { from: 120, to: 58, drop: 0.03, decay: 0.24, click: 0.55, drive: 1.3 }, snare: { tone: 185, toneDecay: 0.13, decay: 0.24, noise: 0.7, bright: 0.5 }, hat: { decay: 0.06, open: 0.42, pitch: 0.9, metal: 0.35 }, clap: { decay: 0.14, tone: 1000 }, tom: { from: 160, to: 105, decay: 0.42 }, perc: { kind: "rim", pitch: 1200, decay: 0.05 }, crash: 1.9 },
  { id: "kit-dusty", name: "Dusty", kick: { from: 130, to: 54, drop: 0.035, decay: 0.28, click: 0.2, drive: 2 }, snare: { tone: 175, toneDecay: 0.09, decay: 0.17, noise: 0.75, bright: 0.35 }, hat: { decay: 0.04, open: 0.2, pitch: 0.8, metal: 0.4 }, clap: { decay: 0.15, tone: 900 }, tom: { from: 150, to: 88, decay: 0.3 }, perc: { kind: "block", pitch: 820, decay: 0.07 }, crash: 1.1, crush: 7 },
  { id: "kit-chip", name: "Game Chip", kick: { from: 300, to: 60, drop: 0.05, decay: 0.16, click: 0, drive: 5 }, snare: { tone: 260, toneDecay: 0.04, decay: 0.12, noise: 1, bright: 0.5 }, hat: { decay: 0.02, open: 0.1, pitch: 1.4, metal: 0.1 }, clap: { decay: 0.09, tone: 1800 }, tom: { from: 400, to: 140, decay: 0.14 }, perc: { kind: "block", pitch: 1250, decay: 0.05 }, crash: 0.6, crush: 4 },
];

const tau = Math.PI * 2;

function render(kit: Kit, key: DrumKey, sr: number) {
  let seed = 48271 + key.length * 7919 + key.charCodeAt(0) * 104729;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  const make = (seconds: number, fn: (t: number, i: number) => number) => {
    const out = new Float32Array(Math.round(seconds * sr));
    for (let i = 0; i < out.length; i++) out[i] = fn(i / sr, i) * Math.min(1, (out.length - i) / (sr * 0.004));
    return out;
  };
  const highpass = (cutoff: number) => {
    const a = Math.exp((-tau * cutoff) / sr);
    let x1 = 0;
    let y1 = 0;
    return (x: number) => {
      y1 = a * (y1 + x - x1);
      x1 = x;
      return y1;
    };
  };
  const lowpass = (cutoff: number) => {
    const a = 1 - Math.exp((-tau * cutoff) / sr);
    let y = 0;
    return (x: number) => (y += a * (x - y));
  };
  const swept = (from: number, to: number, drop: number, decay: number, click: number, drive: number) => {
    let phase = 0;
    return make(decay * 1.7, (t) => {
      phase += (tau * (to + (from - to) * Math.exp(-t / drop))) / sr;
      const body = Math.sin(phase) * Math.exp((-3 * t) / decay);
      return Math.tanh((body + click * noise() * Math.exp(-t / 0.0025)) * drive) / Math.tanh(drive);
    });
  };
  const metal = (decay: number) => {
    const partials = [2.0, 3.0, 4.16, 5.43, 6.79, 8.21].map((r) => r * 132 * 8 * kit.hat.pitch);
    const cut = highpass(6500);
    const cut2 = highpass(5500);
    return make(decay * 3, (t) => {
      let m = 0;
      for (const f of partials) m += Math.sign(Math.sin(tau * f * t));
      const mixed = (m / 6) * kit.hat.metal + noise() * (1 - kit.hat.metal * 0.6);
      return cut2(cut(mixed)) * Math.exp((-2.6 * t) / decay) * 1.3;
    });
  };
  if (key === "kick") return swept(kit.kick.from, kit.kick.to, kit.kick.drop, kit.kick.decay, kit.kick.click, kit.kick.drive);
  if (key === "tom") return swept(kit.tom.from, kit.tom.to, 0.06, kit.tom.decay, 0.1, 1.2);
  if (key === "hat") return metal(kit.hat.decay);
  if (key === "open") return metal(kit.hat.open);
  if (key === "snare") {
    const { tone, toneDecay, decay, noise: level, bright } = kit.snare;
    const cut = highpass(900 + bright * 900);
    const top = lowpass(4000 + bright * 11000);
    return make(decay * 2.4, (t) => {
      const body = (Math.sin(tau * tone * t + 2 * Math.exp(-t / 0.01)) + 0.5 * Math.sin(tau * tone * 1.6 * t)) * Math.exp((-2.5 * t) / toneDecay);
      return Math.tanh((body * 0.7 + top(cut(noise())) * level * Math.exp((-2.6 * t) / decay) * 1.5) * 1.5) * 0.85;
    });
  }
  if (key === "clap") {
    const cut = highpass(kit.clap.tone * 0.7);
    const top = lowpass(kit.clap.tone * 4);
    return make(kit.clap.decay * 2.5, (t) => {
      const bursts = [0, 0.011, 0.023].reduce((sum, at) => sum + (t >= at && t < at + 0.011 ? Math.exp(-(t - at) / 0.004) : 0), 0);
      const tail = t > 0.03 ? Math.exp((-2.6 * (t - 0.03)) / kit.clap.decay) * 0.8 : 0;
      return Math.tanh(top(cut(noise())) * (bursts + tail) * 2.4) * 0.8;
    });
  }
  if (key === "crash") {
    const cut = highpass(3200);
    const ring = [417, 611, 853, 1187, 1499, 1931].map((f) => f * 3.1);
    return make(kit.crash * 1.6, (t) => {
      const m = ring.reduce((sum, f) => sum + Math.sign(Math.sin(tau * f * t)), 0) / 9;
      return cut(noise() * 0.8 + m) * Math.exp((-3 * t) / kit.crash) * Math.min(1, t / 0.002) * 0.6;
    });
  }
  const { kind, pitch, decay } = kit.perc;
  if (kind === "shaker") {
    const cut = highpass(5000);
    return make(decay * 2.5, (t) => cut(noise()) * Math.min(1, t / 0.015) * Math.exp((-3 * t) / decay) * 0.8);
  }
  if (kind === "cowbell") {
    const cut = highpass(400);
    return make(decay * 2, (t) => cut(Math.sign(Math.sin(tau * pitch * t)) + Math.sign(Math.sin(tau * pitch * 1.48 * t))) * (Math.exp(-t / 0.012) * 0.4 + Math.exp((-3 * t) / decay) * 0.25));
  }
  return make(decay * 3, (t) => (Math.sin(tau * pitch * t) + 0.5 * Math.sin(tau * pitch * 1.71 * t) + noise() * (kind === "rim" ? 0.25 : 0.05)) * Math.exp((-3 * t) / decay) * 0.6);
}

const cache = new Map<string, AudioBuffer>();

export const kitById = (id: string) => drumKits.find((k) => k.id === id) ?? (drumKits[0] as Kit);

export function drumBuffer(ctx: BaseAudioContext, kitId: string, key: DrumKey) {
  const kit = kitById(kitId);
  const id = `${ctx.sampleRate}:${kit.id}:${key}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const data = render(kit, key, ctx.sampleRate);
  if (kit.crush) {
    const levels = Math.pow(2, kit.crush - 1);
    const step = kit.crush < 6 ? 5 : 3;
    for (let i = 0; i < data.length; i++) data[i] = i % step === 0 ? Math.round((data[i] as number) * levels) / levels : (data[i - 1] as number);
  }
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buffer.copyToChannel(data, 0);
  cache.set(id, buffer);
  return buffer;
}

const row = (text: string, level = 0.8) => [...text.replace(/\s/g, "")].map((c) => (c === "x" ? level : c === "X" ? 1 : c === "o" ? level * 0.55 : 0));
const beat = (rows: Partial<Record<DrumKey, string>>): StudioPattern => ({ bars: 1, steps: Object.fromEntries(Object.entries(rows).map(([k, text]) => [k, row(text)])) });

export type BeatStarter = { name: string; bpm: number; kit: string; a: StudioPattern; b: StudioPattern };

export const beatStarters: BeatStarter[] = [
  { name: "Straight Pop", bpm: 118, kit: "kit-boom", a: beat({ kick: "X...x...X.x.....", snare: "....X.......X...", hat: "x.o.x.o.x.o.x.o." }), b: beat({ kick: "X...x...X.x...x.", snare: "....X.......X..o", hat: "x.o.x.o.x.o.x...", open: "..............x." }) },
  { name: "Night Trap", bpm: 146, kit: "kit-trap", a: beat({ kick: "X......x..x.....", clap: "........X.......", hat: "x.x.x.x.x.xxx.x.", perc: "......x.......x." }), b: beat({ kick: "X..x......x...x.", clap: "........X.......", hat: "x.x.xxx.x.x.xxxx", open: "....x..........." }) },
  { name: "Warehouse", bpm: 126, kit: "kit-house", a: beat({ kick: "X...X...X...X...", clap: "....x.......x...", open: "..x...x...x...x.", perc: "o.oxo.oxo.oxo.ox" }), b: beat({ kick: "X...X...X...X.x.", clap: "....x.......x..x", open: "..x...x...x...x.", hat: "xxxxxxxxxxxxxxxx" }) },
  { name: "Broken", bpm: 134, kit: "kit-band", a: beat({ kick: "X.X.......XX....", snare: "....X..o.o..X..o", hat: "x.x.x.x.x.x.x.x." }), b: beat({ kick: "X.X.......X.....", snare: "....X..o.o....X.", hat: "x.x.x.x.x.x.x.x.", crash: "X..............." }) },
  { name: "Rainy Desk", bpm: 82, kit: "kit-dusty", a: beat({ kick: "X......xX.......", snare: "....X.......X...", hat: "x.o.x.o.x.o.x.ox" }), b: beat({ kick: "X..x...xX.......", snare: "....X.......X.o.", hat: "x.o.x.o.x.o.x.o.", perc: "..........x....." }) },
];
