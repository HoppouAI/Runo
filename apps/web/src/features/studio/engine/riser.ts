import type { StudioDoc, StudioEffect, StudioTrack } from "@runo/shared";
import { dbToGain, secondsPerBeat } from "../model";
import { valuesAt } from "./automation";
import { choice, convolver, decibels, divisionLength, filterNode, gainNode, hz, impulse, pct, type FxDef, type FxValues } from "./fx-core";
import { riserType } from "./plugins";

const lengths: [name: string, beats: number][] = [["1 beat", 1], ["2 beats", 2], ["1 bar", 4], ["2 bars", 8], ["4 bars", 16]];
const chops: [name: string, division: number][] = [["Off", -1], ["1/4", 4], ["1/8", 2], ["1/8T", 1], ["1/16", 0]];
const longest = 12;
const hop = 240;
const v = (p: FxValues, key: string) => p[key] ?? 0;
const beatsOf = (p: FxValues) => lengths[Math.round(v(p, "length"))]?.[1] ?? 4;

export const riser: FxDef = {
  type: riserType,
  name: "Reverse Reverb Riser",
  blurb: "Swells up out of nowhere and lands right on the first word of every phrase.",
  words: "reverse reverb vocal riser swell build up transition backwards whoosh preverb",
  category: "Voice",
  wide: true,
  params: [
    choice("length", "Riser Length", lengths.map(([name]) => name), 2),
    choice("chop", "Pulse", chops.map(([name]) => name), 0),
    { key: "grab", label: "Uses First", min: 50, max: 2000, value: 450, unit: "ms", log: true },
    { key: "gap", label: "After Silence", min: 50, max: 4000, value: 350, unit: "ms", log: true },
    pct("sense", "Sensitivity", 60),
    pct("size", "Size", 70),
    pct("build", "Build", 55),
    pct("open", "Opens Up", 60),
    { key: "rise", label: "Pitch Rise", min: 0, max: 24, value: 0, unit: "st" },
    pct("voice", "Backwards", 0),
    hz("low", "Low Cut", 20, 2000, 220),
    { key: "width", label: "Width", min: 0, max: 200, value: 130, unit: "%" },
    pct("duck", "Duck", 40),
    decibels("level", "Riser", -36, 12, -4),
    pct("dry", "Original", 100),
  ],
  build: ({ ctx }) => {
    const through = gainNode(ctx);
    return { input: through, output: through, update: () => undefined };
  },
};

export function riserBeats(track: StudioTrack, doc: StudioDoc) {
  const risers = track.effectsOn ? track.effects.filter((e) => e.on && e.type === riserType) : [];
  return Math.max(0, ...risers.map((e) => Math.min(longest / secondsPerBeat(doc.bpm), Math.max(...(track.automation[`fx:${e.id}:length`] ?? []).map((p) => lengths[Math.round(p.value)]?.[1] ?? 4), beatsOf(valuesAt(track, e, null))))));
}

function levelsOf(audio: AudioBuffer) {
  const [left, right] = [audio.getChannelData(0), audio.getChannelData(audio.numberOfChannels > 1 ? 1 : 0)];
  const levels = new Float32Array(Math.ceil(audio.length / hop));
  for (let i = 0; i < audio.length; i++) {
    const size = Math.max(Math.abs(left[i] as number), Math.abs(right[i] as number));
    const at = (i / hop) | 0;
    if (size > (levels[at] as number)) levels[at] = size;
  }
  return levels;
}

function phrases(levels: Float32Array, sampleRate: number, valuesFor: (sample: number) => FxValues) {
  const top = levels.reduce((most, x) => Math.max(most, x), 0);
  const found: number[] = [];
  if (top < 0.0005) return found;
  let quiet = Infinity;
  for (let i = 0; i < levels.length; i++) {
    const p = valuesFor(i * hop);
    const least = top * Math.pow(10, -0.4 - (v(p, "sense") / 100) * 2);
    if ((levels[i] as number) < least) {
      quiet++;
      continue;
    }
    if ((quiet * hop) / sampleRate >= v(p, "gap") / 1000) {
      let at = i;
      while (at > 0 && i - at < 6 && (levels[at - 1] as number) > least * 0.2) at--;
      found.push(at * hop);
    }
    quiet = 0;
  }
  return found;
}

async function swell(audio: AudioBuffer, start: number, p: FxValues, spb: number) {
  const { sampleRate } = audio;
  const seconds = Math.min(longest, beatsOf(p) * spb);
  const frames = Math.min(start, Math.round(seconds * sampleRate));
  const grab = Math.min(audio.length - start, Math.round((v(p, "grab") / 1000) * sampleRate));
  if (frames < 256 || grab < 64) return null;
  const rise = v(p, "rise");
  const room = Math.ceil(frames * 1.05) + grab;
  const ctx = new OfflineAudioContext(2, room, sampleRate);
  const piece = ctx.createBuffer(2, grab, sampleRate);
  let peak = 0;
  for (let c = 0; c < 2; c++) {
    const from = audio.getChannelData(Math.min(c, audio.numberOfChannels - 1));
    const to = piece.getChannelData(c);
    for (let i = 0; i < grab; i++) {
      const x = from[start + grab - 1 - i] as number;
      peak = Math.max(peak, Math.abs(x));
      to[i] = x * Math.min(1, i / 480, (grab - i) / 48);
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = piece;
  const space = convolver(ctx);
  space.buffer = impulse(ctx, Math.max(0.3, seconds * (0.5 + (v(p, "size") / 100) * 1.4)), 0.75, 1, false);
  source.connect(filterNode(ctx, "highpass", v(p, "low"))).connect(space).connect(ctx.destination);
  source.start();
  const wet = await ctx.startRendering();
  const out = [new Float32Array(frames), new Float32Array(frames)] as const;
  const bend = Math.pow(2, (v(p, "build") - 50) / 22);
  const opens = v(p, "open") / 100;
  const division = chops[Math.round(v(p, "chop"))]?.[1] ?? -1;
  const pulse = division < 0 ? 0 : divisionLength(division) * spb * sampleRate;
  const wide = v(p, "width") / 100;
  let most = 0;
  for (let c = 0; c < 2; c++) {
    const from = wet.getChannelData(c);
    const to = out[c] as Float32Array;
    let back = 0;
    let [a, b] = [0, 0];
    for (let i = frames - 1; i >= 0; i--) {
      const at = Math.min(room - 2, grab * 0.5 + back);
      const k = Math.floor(at);
      to[i] = (from[k] as number) + ((from[k + 1] as number) - (from[k] as number)) * (at - k);
      back += Math.pow(2, (-rise * (1 - i / frames)) / 12);
    }
    for (let i = 0; i < frames; i++) {
      const u = i / frames;
      const pole = 1 - Math.exp((-2 * Math.PI * Math.min(19000, 19000 * Math.pow(0.012, opens * (1 - u)))) / sampleRate);
      a += pole * ((to[i] as number) - a);
      b += pole * (a - b);
      const into = pulse ? ((((i - frames) % pulse) + pulse) % pulse) / pulse : 0;
      const gate = pulse ? Math.min(1, into * 24, Math.max(0, (0.62 - into) * 24)) : 1;
      to[i] = b * Math.pow(u, bend) * gate * Math.min(1, (frames - i) / 240);
    }
  }
  const spoken = v(p, "voice") / 100;
  for (let i = 0; i < frames; i++) {
    const [l, r] = [out[0][i] as number, out[1][i] as number];
    const [middle, side] = [(l + r) / 2, ((l - r) / 2) * wide];
    out[0][i] = middle + side;
    out[1][i] = middle - side;
    most = Math.max(most, Math.abs(middle) + Math.abs(side));
  }
  const gain = most > 0 ? (peak * dbToGain(v(p, "level"))) / most : 0;
  for (let c = 0; c < 2; c++) {
    const to = out[c] as Float32Array;
    const said = piece.getChannelData(c);
    for (let i = 0; i < frames; i++) {
      const late = frames - i;
      const words = late <= grab ? (said[grab - late] as number) * (1 - late / grab) : 0;
      to[i] = (to[i] as number) * gain + words * spoken * dbToGain(v(p, "level"));
    }
  }
  return out;
}

export async function applyRiser(track: StudioTrack, effect: StudioEffect, audio: AudioBuffer, beatAt: (sample: number) => number, signal?: AbortSignal) {
  const { sampleRate } = audio;
  const valuesFor = (sample: number) => valuesAt(track, effect, beatAt(sample));
  const spb = 1 / (beatAt(sampleRate) - beatAt(0));
  const levels = levelsOf(audio);
  const top = levels.reduce((most, x) => Math.max(most, x), 0.0001);
  const out = new AudioBuffer({ numberOfChannels: 2, length: audio.length, sampleRate });
  const sides = [0, 1].map((c) => out.getChannelData(c));
  for (const start of phrases(levels, sampleRate, valuesFor)) {
    if (signal?.aborted) throw new Error("Stopped");
    const p = valuesFor(start);
    const made = await swell(audio, start, p, spb);
    if (!made) continue;
    const [first] = made;
    const from = start - first.length;
    let duck = 1;
    for (let i = 0; i < first.length; i++) {
      const loud = Math.min(1, ((levels[((from + i) / hop) | 0] as number) / top) * 2.5);
      duck += (1 - loud * (v(p, "duck") / 100) - duck) * 0.0008;
      sides.forEach((side, c) => {
        side[from + i] = (side[from + i] as number) + (made[c]?.[i] as number) * duck;
      });
    }
  }
  for (let at = 0; at < audio.length; at += hop) {
    const dry = v(valuesFor(at), "dry") / 100;
    sides.forEach((side, c) => {
      const plain = audio.getChannelData(Math.min(c, audio.numberOfChannels - 1));
      for (let i = at; i < Math.min(audio.length, at + hop); i++) side[i] = (side[i] as number) + (plain[i] as number) * dry;
    });
  }
  return out;
}
