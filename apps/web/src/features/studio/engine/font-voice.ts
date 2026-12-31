import { filterNode, gainNode } from "./fx-core";
import { bend } from "./font-mods";
import { fontBuffer, isOpen, openSample, type LoadedFont } from "./fonts";
import type { Voice } from "./instruments";
import { gen, type FontZone } from "./sf2";

type Point = { at: number; value: number; bend?: boolean };

const loudness = 0.45;
const museLoudness = 1.15;
const silent = 1e-5;
const longest = 20;
const seconds = (cents: number) => Math.min(100, Math.pow(2, cents / 1200));
const hertz = (cents: number) => 8.176 * Math.pow(2, cents / 1200);
const quiet = (centibels: number) => Math.pow(10, -centibels / 200);

const of = ({ gens }: FontZone, key: number) => gens[key] as number;

function levelAt(points: Point[], time: number) {
  let before = points[0] as Point;
  for (const next of points) {
    if (next.at > time) {
      const x = (time - before.at) / (next.at - before.at);
      if (x <= 0) return before.value;
      return next.bend ? before.value * Math.pow(next.value / before.value, x) : before.value + (next.value - before.value) * x;
    }
    before = next;
  }
  return before.value;
}

function shape(param: AudioParam, points: Point[]) {
  const [first, ...rest] = points as [Point, ...Point[]];
  param.setValueAtTime(first.value, first.at);
  for (const p of rest) p.bend ? param.exponentialRampToValueAtTime(p.value, p.at) : param.linearRampToValueAtTime(p.value, p.at);
}

function cut(param: AudioParam, points: Point[], time: number) {
  const value = levelAt(points, time);
  const next = points.find((p) => p.at > time);
  param.cancelScheduledValues(time);
  if (next?.bend) param.exponentialRampToValueAtTime(value, time);
  else param.linearRampToValueAtTime(value, time);
  return value;
}

function envelope(zone: FontZone, keys: { delay: number; attack: number; hold: number; decay: number; holdKey: number; decayKey: number }, pitch: number, time: number) {
  const away = 60 - pitch;
  const start = time + seconds(of(zone, keys.delay));
  const top = start + Math.max(0.001, seconds(of(zone, keys.attack)));
  const held = top + seconds(of(zone, keys.hold) + of(zone, keys.holdKey) * away);
  return { start, top, held, decay: seconds(of(zone, keys.decay) + of(zone, keys.decayKey) * away) };
}

const volumeKeys = { delay: gen.delay, attack: gen.attack, hold: gen.hold, decay: gen.decay, holdKey: gen.holdKey, decayKey: gen.decayKey };
const modKeys = { delay: gen.modDelay, attack: gen.modAttack, hold: gen.modHold, decay: gen.modDecay, holdKey: gen.modHoldKey, decayKey: gen.modDecayKey };

function volumePoints(zone: FontZone, pitch: number, level: number, time: number): Point[] {
  const { start, top, held, decay } = envelope(zone, volumeKeys, pitch, time);
  const sustain = Math.max(0, Math.min(1000, of(zone, gen.sustain)));
  const points: Point[] = [{ at: time, value: 0 }];
  if (start - time > 0.002) points.push({ at: start, value: 0 });
  points.push({ at: top, value: level }, { at: held, value: level });
  if (sustain > 0) points.push({ at: held + Math.max(0.002, (decay * sustain) / 1000), value: level * Math.max(silent, quiet(sustain)), bend: true });
  return points;
}

function modPoints(zone: FontZone, pitch: number, amount: number, time: number): Point[] {
  const { start, top, held, decay } = envelope(zone, modKeys, pitch, time);
  const drop = Math.max(0, Math.min(1000, of(zone, gen.modSustain))) / 1000;
  return [
    { at: time, value: 0 },
    { at: start, value: 0 },
    { at: top, value: amount },
    { at: held, value: amount },
    { at: held + Math.max(0.002, decay * drop), value: amount * (1 - drop) },
  ];
}

function startZone(ctx: BaseAudioContext, out: AudioNode, loaded: LoadedFont, zone: FontZone, pitch: number, velocity: number, time: number): Voice {
  const { sample } = zone;
  const get = (key: number) => of(zone, key);
  const note = get(gen.keynum) >= 0 ? get(gen.keynum) : pitch;
  const hit = get(gen.velocity) > 0 ? get(gen.velocity) / 127 : velocity;
  const buffer = fontBuffer(ctx, loaded, sample);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const root = get(gen.root) >= 0 ? get(gen.root) : sample.root;
  const cents = (note - root) * get(gen.scale) + get(gen.coarse) * 100 + get(gen.fine) + sample.cents;
  source.playbackRate.value = (Math.pow(2, cents / 1200) * sample.rate) / buffer.sampleRate;

  const loopStart = sample.loopStart + get(gen.startLoop) + get(gen.startLoopCoarse) * 32768 - sample.start;
  const loopEnd = sample.loopEnd + get(gen.endLoop) + get(gen.endLoopCoarse) * 32768 - sample.start;
  const loops = (get(gen.loops) & 1) === 1 && loopStart >= 0 && loopEnd - loopStart > 1 && loopEnd <= buffer.length;
  if (loops) {
    source.loop = true;
    source.loopStart = loopStart / buffer.sampleRate;
    source.loopEnd = loopEnd / buffer.sampleRate;
  }

  const amp = gainNode(ctx, 0);
  const level = zone.quieter === undefined ? loudness * hit * hit * quiet(Math.max(0, get(gen.attenuation)) * 0.4) : museLoudness * quiet(Math.max(0, get(gen.attenuation) * 0.4 + zone.quieter));
  const volume = volumePoints(zone, pitch, Math.max(silent, level), time);
  shape(amp.gain, volume);

  const curves: { param: AudioParam; points: Point[] }[] = [];
  const follow = (param: AudioParam | undefined, amount: number) => {
    if (!param || amount === 0) return;
    const points = modPoints(zone, pitch, amount, time);
    shape(param, points);
    curves.push({ param, points });
  };
  follow(source.detune, get(gen.modEnvPitch));

  let tail: AudioNode = source;
  const cutoff = get(gen.cutoff);
  let filter: BiquadFilterNode | null = null;
  if (cutoff < 13400 || get(gen.modEnvCutoff) < 0 || get(gen.modLfoCutoff) !== 0) {
    filter = filterNode(ctx, "lowpass", Math.min(ctx.sampleRate / 2 - 200, hertz(Math.max(1500, Math.min(13500, cutoff)))), Math.max(0, get(gen.q)) / 10 - 3.01);
    follow(filter.detune, get(gen.modEnvCutoff));
    tail.connect(filter);
    tail = filter;
  }

  const waves: OscillatorNode[] = [];
  const wave = (rate: number, delay: number, aims: [AudioParam | undefined, number][]) => {
    const used = aims.filter((aim): aim is [AudioParam, number] => !!aim[0] && aim[1] !== 0);
    if (used.length === 0) return;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = Math.min(100, hertz(rate));
    for (const [param, amount] of used) osc.connect(gainNode(ctx, amount)).connect(param);
    osc.start(time + seconds(delay));
    waves.push(osc);
  };
  wave(get(gen.vibLfoRate), get(gen.vibLfoDelay), [[source.detune, get(gen.vibLfoPitch)]]);
  const swell = get(gen.modLfoVolume);
  const tremolo = swell ? gainNode(ctx, 1) : null;
  wave(get(gen.modLfoRate), get(gen.modLfoDelay), [[source.detune, get(gen.modLfoPitch)], [filter?.detune, get(gen.modLfoCutoff)], [tremolo?.gain, 1 - quiet(Math.abs(swell))]]);
  if (tremolo) {
    tail.connect(tremolo);
    tail = tremolo;
  }
  tail.connect(amp);
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.max(-1, Math.min(1, get(gen.pan) / 500));
  amp.connect(pan).connect(out);

  source.start(time, Math.max(0, get(gen.start) + get(gen.startCoarse) * 32768) / buffer.sampleRate);
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    for (const osc of waves) osc.stop();
    pan.disconnect();
    amp.disconnect();
  };
  source.onended = finish;
  const release = Math.max(0.012, Math.min(longest, seconds(get(gen.release))));
  let stopped = false;
  return {
    stop: (wanted) => {
      if (ended || stopped) return;
      stopped = true;
      const at = Math.max(wanted, ctx.currentTime, time + 0.002);
      cut(amp.gain, volume, at);
      amp.gain.setTargetAtTime(0, at, release / 11.5);
      const fall = Math.max(0.002, seconds(get(gen.modRelease)));
      for (const { param, points } of curves) {
        const value = cut(param, points, at);
        param.linearRampToValueAtTime(0, at + fall * Math.min(1, Math.abs(value / Math.max(1, Math.abs(points[2]?.value ?? 1)))) + 0.001);
      }
      source.stop(at + release * 0.8 + 0.02);
    },
    kill: () => {
      if (ended) return;
      source.stop();
      finish();
    },
  };
}

const chokes = new WeakMap<AudioNode, Map<number, Voice>>();

export const hitOf = (velocity: number) => Math.max(1, Math.min(127, Math.round(velocity * 127)));

export function zonesFor({ font }: LoadedFont, bank: number, program: number, pitch: number, hit: number) {
  return font.zones(bank, program).filter((z) => pitch >= z.keys[0] && pitch <= z.keys[1] && hit >= z.velocities[0] && hit <= z.velocities[1]);
}

export function startLater(ctx: BaseAudioContext, time: number, ready: Promise<unknown>, start: (time: number) => Voice): Voice {
  let voice: Voice | null = null;
  let stopAt = Infinity;
  ready.then(
    () => {
      const at = Math.max(time, ctx.currentTime);
      if (at >= stopAt) return;
      voice = start(at);
      if (Number.isFinite(stopAt)) voice.stop(stopAt);
    },
    () => undefined,
  );
  return {
    stop: (at) => (voice ? voice.stop(at) : (stopAt = Math.min(stopAt, at))),
    kill: () => (voice ? voice.kill() : (stopAt = -Infinity)),
  };
}

export function startFontVoice(ctx: BaseAudioContext, out: AudioNode, loaded: LoadedFont, bank: number, program: number, pitch: number, velocity: number, time: number): Voice {
  const hit = hitOf(velocity);
  const found = zonesFor(loaded, bank, program, pitch, hit);
  if (!found.every((z) => isOpen(loaded, z.sample))) return startLater(ctx, time, Promise.all(found.map((z) => openSample(loaded, z.sample))), (at) => startFontVoice(ctx, out, loaded, bank, program, pitch, velocity, at));
  const zones = found.map((z) => (z.mods ? { ...z, ...bend(z.gens, z.mods, hit, pitch) } : z));
  const group = zones.map((z) => of(z, gen.exclusive)).find((g) => g > 0) ?? 0;
  const held = chokes.get(out) ?? new Map<number, Voice>();
  chokes.set(out, held);
  if (group) held.get(group)?.stop(time);
  const voices = zones.map((zone) => startZone(ctx, out, loaded, zone, pitch, velocity, time));
  const voice: Voice = { stop: (at) => voices.forEach((v) => v.stop(at)), kill: () => voices.forEach((v) => v.kill()) };
  if (group) held.set(group, voice);
  return voice;
}
