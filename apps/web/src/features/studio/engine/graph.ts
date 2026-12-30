import type { StudioDoc, StudioEffect, StudioMaster, StudioTrack } from "@runo/shared";
import { folderGain, isHeard } from "../groups";
import { automationAt, clamp, dbToGain, faderScale, panScale } from "../model";
import { poweredAt, powerKey, ridesKnobs, valuesAt } from "./automation";
import { moveKnobs, scheduleCues, settleCue } from "./cues";
import { effectDef, effectValues } from "./effects";
import { chain, convolver, endWorker, filterNode, gainNode, impulse, limiterLag, measureLags, setParam, shaperLag, withWorkers, worklet, workletParam, type FxNode } from "./fx-core";
import { Panner, sideGain } from "./panner";
import { TuneNode } from "./tune-node";
import { tuneLatency, type TuneCurve } from "./tune-knobs";

export type WorkletFiles = { effects: string; rack: string; tape: string; voice: string[] };
let files: WorkletFiles = { effects: "", rack: "", tape: "", voice: [] };
export const setWorklets = (next: WorkletFiles) => {
  files = next;
};

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

export function loadWorklets(ctx: BaseAudioContext) {
  const hit = loaded.get(ctx);
  if (hit) return hit;
  const add = (file: string) => ctx.audioWorklet.addModule(file);
  const inOrder = async () => {
    for (const file of files.voice) await add(file);
  };
  const promise = Promise.all([measureLags(), add(files.effects), add(files.rack), add(files.tape), inOrder()]).then(() => undefined);
  promise.catch(() => loaded.delete(ctx));
  loaded.set(ctx, promise);
  return promise;
}

type Gate = { wet: GainNode; dry: GainNode; wait: DelayNode };
type Blend = { wet: GainNode; dry: GainNode; wait: DelayNode };
type Slot = { id: string; type: string; node: FxNode; workers: AudioWorkletNode[]; output: AudioNode; gate: Gate | null; last: string };
const fade = 0.005;

export const activeEffects = (track: StudioTrack) => (track.effectsOn ? track.effects.filter((e) => e.on && effectDef(e.type)) : []);
export const isTuned = (track: StudioTrack) => track.tune.on && track.type === "audio";
export const effectLag = (effect: StudioEffect) => effectDef(effect.type)?.lag?.(effectValues(effect)) ?? 0;
const isGated = (track: StudioTrack, effect: StudioEffect) => !!track.automation[powerKey(effect.id)]?.length;

export const isBlended = (track: StudioTrack) => activeEffects(track).length > 0 && (track.blend < 1 || !!track.automation.blend?.length);
const effectsLag = (track: StudioTrack) => activeEffects(track).reduce((sum, e) => sum + effectLag(e), 0);
const shareAt = (track: StudioTrack, key: "blend" | "reverb", beat: number) => clamp(automationAt(track.automation[key] ?? [], beat, track[key]), 0, 1);
export const sendAt = (track: StudioTrack, beat: number) => shareAt(track, "reverb", beat) * 0.9;

export function trackDelay(track: StudioTrack, monitored: boolean, sampleRate: number) {
  const wait = isTuned(track) ? tuneLatency(track, monitored, sampleRate) : 0;
  return wait + effectsLag(track);
}

export class TrackStrip {
  readonly input: GainNode;
  readonly wet: GainNode;
  delay = 0;
  monitored = false;
  after = 0;
  asleep = false;
  woke = false;
  busyAt = 0;
  curve: TuneCurve | undefined;
  private readonly fader: GainNode;
  private readonly panner: Panner;
  private readonly send: GainNode;
  private readonly audible: GainNode;
  private readonly meter: AnalyserNode;
  private readonly meterData = new Float32Array(1024);
  private slots: Slot[] = [];
  private blend: Blend | null = null;
  private tune: TuneNode | null = null;
  private shape = "";
  private track: StudioTrack | null = null;
  private lastSync: { time: number; beat: number } | null = null;
  private ridden: number | null = null;
  private spot = 0;

  constructor(
    private ctx: BaseAudioContext,
    private bpm: () => number,
    destination: AudioNode,
    reverb: AudioNode,
  ) {
    this.input = gainNode(ctx);
    this.fader = gainNode(ctx);
    this.panner = new Panner(ctx);
    this.audible = gainNode(ctx);
    this.send = gainNode(ctx, 0);
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 1024;
    this.fader.connect(this.panner.input);
    this.panner.output.connect(this.audible).connect(destination);
    this.audible.connect(this.send).connect(reverb);
    this.audible.connect(this.meter);
    this.input.connect(this.fader);
    this.wet = gainNode(ctx);
    this.wet.connect(this.fader);
  }

  skipPanner(destination: AudioNode) {
    this.fader.disconnect();
    this.fader.connect(destination);
  }

  update(track: StudioTrack, doc: StudioDoc, live: boolean) {
    const now = live ? this.ctx.currentTime : null;
    const effects = activeEffects(track);
    this.delay = trackDelay(track, this.monitored, this.ctx.sampleRate);
    const shape = `${isTuned(track) ? `tune${track.tune.range}${tuneLatency(track, this.monitored, this.ctx.sampleRate)}|` : ""}${isBlended(track) ? "blend|" : ""}${effects.map((e) => `${e.id}:${e.type}${isGated(track, e) ? "~" : ""}`).join("|")}`;
    if (!this.asleep && shape !== this.shape) this.rebuild(track, doc, effects, shape);
    else if (this.track !== track || !live) {
      effects.forEach((effect, i) => {
        const slot = this.slots[i];
        if (slot) moveKnobs(slot.node, track, effect, this.ridden, now);
        if (slot?.gate) setParam(slot.gate.wait.delayTime, effectLag(effect), now);
      });
    }
    this.tune?.update(track, doc, this.monitored, this.spot);
    if (!track.automation.volume?.length) setParam(this.fader.gain, dbToGain(track.volume), now);
    if (!track.automation.pan?.length) this.panner.set(track.pan, now);
    if (!track.automation.reverb?.length) setParam(this.send.gain, track.reverb * 0.9, now);
    if (this.blend) {
      setParam(this.blend.wait.delayTime, effectsLag(track), now);
      if (!track.automation.blend?.length) this.mix(track.blend, now);
    }
    setParam(this.audible.gain, isHeard(doc, track) ? folderGain(doc, track) : 0, now);
    this.track = track;
  }

  private mix(wet: number, now: number | null) {
    if (!this.blend) return;
    setParam(this.blend.wet.gain, wet, now);
    setParam(this.blend.dry.gain, 1 - wet, now);
  }

  private clear() {
    this.input.disconnect();
    this.blend?.wet.disconnect();
    this.blend?.dry.disconnect();
    this.blend = null;
    for (const slot of this.slots) {
      slot.node.stop?.();
      slot.node.output.disconnect();
      slot.output.disconnect();
      slot.workers.forEach(endWorker);
    }
    this.slots = [];
    this.tune?.end();
    this.tune = null;
  }

  private rebuild(track: StudioTrack, doc: StudioDoc, effects: StudioEffect[], shape: string) {
    this.clear();
    const from = this.lastSync && Math.max(this.lastSync.time, this.ctx.currentTime + 0.01);
    let tail: AudioNode = this.input;
    if (shape.startsWith("tune")) {
      this.tune = new TuneNode(this.ctx, track, doc, this.monitored, this.spot, this.curve);
      tail.connect(this.tune.node);
      tail = this.tune.node;
    }
    if (isBlended(track)) {
      const wait = this.ctx.createDelay(1);
      wait.delayTime.value = effectsLag(track);
      this.blend = { wet: gainNode(this.ctx), dry: gainNode(this.ctx, 0), wait };
      this.mix(shareAt(track, "blend", this.spot), null);
      tail.connect(wait).connect(this.blend.dry).connect(this.fader);
    }
    this.slots = effects.map((effect) => {
      const { made: node, used: workers } = withWorkers(() => (effectDef(effect.type) as NonNullable<ReturnType<typeof effectDef>>).build({ ctx: this.ctx, bpm: this.bpm }));
      moveKnobs(node, track, effect, this.ridden, null);
      settleCue(node, track, effect, this.spot, null);
      if (this.lastSync && from !== null) node.sync?.(from, this.lastSync.beat + ((from - this.lastSync.time) * this.bpm()) / 60);
      const gate = isGated(track, effect) ? this.buildGate(track, effect) : null;
      const output = gate ? gainNode(this.ctx) : node.output;
      if (gate) {
        tail.connect(gate.wet).connect(node.input);
        tail.connect(gate.dry).connect(gate.wait).connect(output);
        node.output.connect(output);
      } else tail.connect(node.input);
      tail = output;
      return { id: effect.id, type: effect.type, node, workers, output, gate, last: "" };
    });
    if (this.blend) tail.connect(this.blend.wet).connect(this.fader);
    else tail.connect(this.fader);
    this.shape = shape;
  }

  private buildGate(track: StudioTrack, effect: StudioEffect): Gate {
    const on = poweredAt(track.automation[powerKey(effect.id)], this.spot);
    const wait = this.ctx.createDelay(0.2);
    wait.delayTime.value = effectLag(effect);
    return { wet: gainNode(this.ctx, on ? 1 : 0), dry: gainNode(this.ctx, on ? 0 : 1), wait };
  }

  private switchEffects(track: StudioTrack, fromBeat: number, toBeat: number, timeOf: (beat: number) => number, fresh: boolean) {
    let left = this.after;
    for (const slot of [...this.slots].reverse()) {
      const effect = track.effects.find((e) => e.id === slot.id);
      if (effect) left += effectLag(effect);
      const points = track.automation[powerKey(slot.id)];
      const wait = left;
      const at = (beat: number) => Math.max(0, timeOf(beat) - wait);
      if (effect) scheduleCues(slot.node, track, effect, fromBeat, toBeat, at, fresh);
      if (!slot.gate || !points?.length) continue;
      let on = poweredAt(points, fresh ? fromBeat : fromBeat - 1e-6);
      const sides = [
        { param: slot.gate.wet.gain, level: (x: boolean) => (x ? 1 : 0) },
        { param: slot.gate.dry.gain, level: (x: boolean) => (x ? 0 : 1) },
      ];
      if (fresh) {
        for (const { param, level } of sides) {
          param.cancelScheduledValues(at(fromBeat));
          param.setValueAtTime(level(on), at(fromBeat));
        }
      }
      for (const p of points) {
        if (p.beat >= toBeat || (fresh ? p.beat <= fromBeat : p.beat < fromBeat)) continue;
        const next = p.value >= 0.5;
        if (next === on) continue;
        for (const { param, level } of sides) {
          param.setValueAtTime(level(on), Math.max(0, at(p.beat) - fade));
          param.linearRampToValueAtTime(level(next), at(p.beat));
        }
        on = next;
      }
    }
  }

  sync(time: number, beat: number) {
    this.lastSync = { time, beat };
    for (const slot of this.slots) slot.node.sync?.(time, beat);
  }

  unsync() {
    this.lastSync = null;
    for (const slot of this.slots) if (slot.node.sync) slot.node.stop?.();
    const now = this.ctx.currentTime;
    this.fader.gain.cancelScheduledValues(now);
    for (const side of this.panner.sides) side.cancelScheduledValues(now);
    this.send.gain.cancelScheduledValues(now);
    this.blend?.wet.gain.cancelScheduledValues(now);
    this.blend?.dry.gain.cancelScheduledValues(now);
    for (const { gate, node } of this.slots) {
      if (node.cued) node.cue?.cancelScheduledValues(now);
      gate?.wet.gain.cancelScheduledValues(now);
      gate?.dry.gain.cancelScheduledValues(now);
    }
  }

  automate(track: StudioTrack, fromBeat: number, toBeat: number, timeOf: (beat: number) => number, fresh: boolean) {
    const { volume = [], pan = [], reverb = [], blend = [] } = track.automation;
    this.switchEffects(track, fromBeat, toBeat, timeOf, fresh);
    const lanes = [
      { param: this.fader.gain, points: volume, at: (beat: number) => dbToGain(automationAt(volume, beat, 0, faderScale)) },
      ...([0, 1] as const).map((side) => ({ param: this.panner.sides[side], points: pan, at: (beat: number) => sideGain(clamp(automationAt(pan, beat, 0, panScale), -1, 1), side) })),
      { param: this.send.gain, points: reverb, at: (beat: number) => sendAt(track, beat) },
    ];
    if (this.blend) {
      lanes.push({ param: this.blend.wet.gain, points: blend, at: (beat: number) => shareAt(track, "blend", beat) }, { param: this.blend.dry.gain, points: blend, at: (beat: number) => 1 - shareAt(track, "blend", beat) });
    }
    for (const { param, points, at } of lanes) {
      if (points.length === 0) continue;
      if (fresh) {
        param.cancelScheduledValues(timeOf(fromBeat));
        param.setValueAtTime(at(fromBeat), timeOf(fromBeat));
      }
      const stops = [fromBeat, ...points.filter((p) => p.beat > fromBeat && p.beat < toBeat).map((p) => p.beat), toBeat];
      for (const [i, end] of stops.entries()) {
        const start = stops[i - 1];
        if (start === undefined || end <= start) continue;
        const flat = at(start) === at((start + end) / 2) && at(end) === at((start + end) / 2);
        const pieces = flat ? 1 : Math.ceil((timeOf(end) - timeOf(start)) / 0.02);
        for (let k = 1; k <= pieces; k++) {
          const beat = k === pieces ? end : start + ((end - start) * k) / pieces;
          param.linearRampToValueAtTime(at(beat), timeOf(beat));
        }
      }
    }
  }

  knobs(track: StudioTrack, beat: number) {
    return this.slots.flatMap((slot) => {
      const effect = track.effects.find((e) => e.id === slot.id);
      if (!effect) return [];
      return [{ slot, effect, key: Object.values(valuesAt(track, effect, beat)).join() }];
    });
  }

  park(track: StudioTrack, beat: number) {
    const now = this.ctx.currentTime;
    this.ride(track, beat, now);
    for (const { id, gate, node } of this.slots) {
      const effect = track.effects.find((e) => e.id === id);
      if (effect) settleCue(node, track, effect, beat, now);
      if (!gate) continue;
      const on = poweredAt(track.automation[powerKey(id)], beat);
      setParam(gate.wet.gain, on ? 1 : 0, now);
      setParam(gate.dry.gain, on ? 0 : 1, now);
    }
  }

  ride(track: StudioTrack, beat: number, now: number | null) {
    this.spot = beat;
    this.tune?.ride(track, beat);
    if (!ridesKnobs(track)) return void (this.ridden = null);
    this.ridden = beat;
    for (const { slot, effect, key } of this.knobs(track, beat)) {
      if (slot.last === key) continue;
      slot.last = key;
      moveKnobs(slot.node, track, effect, beat, now);
    }
  }

  sung(time: number) {
    return (this.track && this.tune?.sungAt(time - effectsLag(this.track))) ?? null;
  }

  level() {
    this.meter.getFloatTimeDomainData(this.meterData);
    let peak = 0;
    for (const x of this.meterData) peak = Math.max(peak, Math.abs(x));
    return peak;
  }

  sleep() {
    this.clear();
    this.shape = "asleep";
    this.asleep = true;
  }

  wake(track: StudioTrack, doc: StudioDoc, beat: number) {
    if (!this.asleep) return;
    this.asleep = false;
    this.woke = true;
    this.spot = beat;
    this.ridden = ridesKnobs(track) ? beat : null;
    this.update(track, doc, true);
  }

  dispose() {
    this.clear();
    this.audible.disconnect();
  }
}

export type MasterLook = { id: string; name: string; blurb: string; tone: [low: number, mud: number, presence: number, air: number]; drive: number; width: number; warmth: number; squeeze?: [threshold: number, ratio: number]; ceiling?: number };

export const masterLooks: MasterLook[] = [
  { id: "balanced", name: "Balanced", blurb: "A bit of everything.", tone: [1, -1, 0.8, 1.2], drive: 5, width: 1.05, warmth: 0.1 },
  { id: "polished", name: "Polished", blurb: "Clear top, light squeeze, full level.", tone: [-0.5, 0, 1.2, 3.1], drive: 8.3, width: 1, warmth: 0, squeeze: [-11, 1.8], ceiling: -0.3 },
  { id: "loud", name: "Loud", blurb: "Pushed hard for energy.", tone: [1.8, -1.6, 1.6, 1.6], drive: 9, width: 1.05, warmth: 0.25 },
  { id: "bright", name: "Bright", blurb: "Clear and open.", tone: [0, -1.8, 1.4, 3.4], drive: 5, width: 1.1, warmth: 0 },
  { id: "warm", name: "Warm", blurb: "Thick and soft on top.", tone: [2.4, 0.6, -0.6, -1.4], drive: 5, width: 1, warmth: 0.6 },
  { id: "gentle", name: "Gentle", blurb: "Barely touched.", tone: [0.4, -0.4, 0.3, 0.6], drive: 2.5, width: 1, warmth: 0 },
  { id: "wide", name: "Wide", blurb: "Spread out to the sides.", tone: [0.8, -1.2, 0.6, 2], drive: 5, width: 1.4, warmth: 0.1 },
  { id: "deep", name: "Deep", blurb: "Heavy lows, big and slow.", tone: [3.6, -1, 0.2, 0.8], drive: 5.5, width: 1.15, warmth: 0.3 },
  { id: "tight", name: "Tight", blurb: "Controlled lows, sharp hits.", tone: [-0.6, -2.4, 2, 1.4], drive: 6.5, width: 1, warmth: 0.05 },
];

export const masterLag = () => shaperLag() + limiterLag;

export const buildFx = (type: string, ctx: BaseAudioContext) => (effectDef(type) as NonNullable<ReturnType<typeof effectDef>>).build({ ctx, bpm: () => 120 });

export function masterSettings(master: StudioMaster) {
  const look = masterLooks.find((l) => l.id === master.preset);
  const strength = look ? 0.4 + master.intensity * 1.2 : 0;
  return {
    mastered: !!look,
    tones: (look?.tone ?? [0, 0, 0, 0]).map((gain) => gain * strength),
    eq: [master.low, master.mid, master.high].map((gain) => (master.eqOn ? gain : 0)),
    warmth: (look?.warmth ?? 0) * 50 * strength,
    width: look ? 100 + (look.width - 1) * 100 * strength : 100,
    gain: dbToGain(master.volume),
    glue: { threshold: look ? (look.squeeze?.[0] ?? -14 - 6 * strength) : 0, ratio: look ? (look.squeeze?.[1] ?? 1.4 + 0.8 * strength) : 1, attack: 0.025, release: 0.2, makeup: look ? look.drive * strength * 0.55 : 0 },
    limit: { drive: look ? look.drive * strength * 0.45 : 0, ceiling: look ? (look.ceiling ?? -1) : -0.3 },
  };
}

export class MasterFront {
  readonly input: GainNode;
  readonly reverb: GainNode;
  readonly mastered: AudioNode;
  readonly plain: DelayNode;
  private tones: BiquadFilterNode[];
  private eq: BiquadFilterNode[];
  private warmth: FxNode;
  private wired = "";

  constructor(ctx: BaseAudioContext, withReverb = true) {
    this.input = gainNode(ctx);
    this.reverb = gainNode(ctx);
    if (withReverb) {
      const space = convolver(ctx);
      space.buffer = impulse(ctx, 1.9, 0.65);
      this.reverb.connect(filterNode(ctx, "highpass", 180)).connect(space).connect(this.input);
    }
    this.eq = [filterNode(ctx, "lowshelf", 140), filterNode(ctx, "peaking", 1200, 0.6), filterNode(ctx, "highshelf", 5200)];
    this.tones = [filterNode(ctx, "lowshelf", 95), filterNode(ctx, "peaking", 330, 0.9), filterNode(ctx, "peaking", 3200, 0.7), filterNode(ctx, "highshelf", 9500)];
    this.warmth = buildFx("warmth", ctx);
    this.mastered = this.warmth.output;
    this.plain = ctx.createDelay(0.1);
    this.plain.delayTime.value = shaperLag();
    chain(...this.eq);
    chain(...this.tones, this.warmth.input);
  }

  private wire(eq: boolean, mastered: boolean) {
    const key = `${eq}${mastered}`;
    if (key === this.wired) return;
    this.wired = key;
    const last = this.eq[this.eq.length - 1] as AudioNode;
    this.input.disconnect();
    last.disconnect();
    const next = (mastered ? this.tones[0] : this.plain) as AudioNode;
    if (eq) this.input.connect(this.eq[0] as AudioNode);
    (eq ? last : this.input).connect(next);
  }

  update(settings: ReturnType<typeof masterSettings>, eq: boolean, now: number | null) {
    this.wire(eq, settings.mastered);
    this.tones.forEach((node, i) => setParam(node.gain, settings.tones[i] ?? 0, now));
    this.eq.forEach((node, i) => setParam(node.gain, settings.eq[i] ?? 0, now));
    this.warmth.update({ amount: settings.warmth }, now);
  }
}

export class MasterStrip {
  readonly input: GainNode;
  readonly reverb: GainNode;
  readonly output: GainNode;
  private front: MasterFront;
  private glue: AudioWorkletNode;
  private width: FxNode;
  private limiter: AudioWorkletNode;
  private meters: [AnalyserNode, AnalyserNode];
  private meterData = new Float32Array(1024);

  constructor(private ctx: BaseAudioContext, destination: AudioNode) {
    this.front = new MasterFront(ctx);
    this.input = this.front.input;
    this.reverb = this.front.reverb;
    this.glue = worklet(ctx, "runo-dynamics");
    this.width = buildFx("width", ctx);
    this.limiter = worklet(ctx, "runo-limiter");
    this.output = gainNode(ctx);
    this.front.mastered.connect(this.glue).connect(this.width.input);
    this.width.output.connect(this.output);
    this.front.plain.connect(this.output);
    this.output.connect(this.limiter).connect(destination);
    const split = ctx.createChannelSplitter(2);
    this.limiter.connect(split);
    this.meters = [ctx.createAnalyser(), ctx.createAnalyser()];
    this.meters.forEach((m, i) => {
      m.fftSize = 1024;
      split.connect(m, i);
    });
  }

  update(master: StudioMaster, live: boolean) {
    const now = live ? this.ctx.currentTime : null;
    const settings = masterSettings(master);
    this.front.update(settings, live || master.eqOn, now);
    this.width.update({ width: settings.width }, now);
    for (const [name, value] of Object.entries(settings.glue)) workletParam(this.glue, name, value, now);
    for (const [name, value] of Object.entries(settings.limit)) workletParam(this.limiter, name, value, now);
    setParam(this.output.gain, settings.gain, now);
  }

  levels(): [number, number] {
    return this.meters.map((m) => {
      m.getFloatTimeDomainData(this.meterData);
      let peak = 0;
      for (const x of this.meterData) peak = Math.max(peak, Math.abs(x));
      return peak;
    }) as [number, number];
  }
}
