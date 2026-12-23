import type { StudioDoc, StudioEffect, StudioMaster, StudioTrack } from "@runo/shared";
import { automationAt, clamp, dbToGain } from "../model";
import { effectDef, effectValues } from "./effects";
import { chain, convolver, filterNode, gainNode, impulse, setParam, worklet, workletParam, type FxNode } from "./fx-core";
import { tuneLatency, tuneOptions } from "./tune-styles";
import chaserUrl from "./tune-chaser.js?url&no-inline";
import tuneUrl from "./tune-worklet.js?url";
import workletUrl from "./worklets.js?url";

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

export function loadWorklets(ctx: BaseAudioContext) {
  const hit = loaded.get(ctx);
  if (hit) return hit;
  const promise = Promise.all([ctx.audioWorklet.addModule(workletUrl), ctx.audioWorklet.addModule(chaserUrl).then(() => ctx.audioWorklet.addModule(tuneUrl))]).then(() => undefined);
  promise.catch(() => loaded.delete(ctx));
  loaded.set(ctx, promise);
  return promise;
}

type Slot = { id: string; type: string; node: FxNode; on: boolean };

export class TrackStrip {
  readonly input: GainNode;
  delay = 0;
  monitored = false;
  private readonly fader: GainNode;
  private readonly panner: StereoPannerNode;
  private readonly send: GainNode;
  private readonly audible: GainNode;
  private readonly meter: AnalyserNode;
  private readonly meterData = new Float32Array(1024);
  private slots: Slot[] = [];
  private tune: AudioWorkletNode | null = null;
  private tuneKey = "";
  private shape = "";
  private track: StudioTrack | null = null;
  private lastSync: { time: number; beat: number } | null = null;

  constructor(
    private ctx: BaseAudioContext,
    private bpm: () => number,
    destination: AudioNode,
    reverb: AudioNode,
  ) {
    this.input = gainNode(ctx);
    this.fader = gainNode(ctx);
    this.panner = ctx.createStereoPanner();
    this.audible = gainNode(ctx);
    this.send = gainNode(ctx, 0);
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 1024;
    this.fader.connect(this.panner).connect(this.audible).connect(destination);
    this.audible.connect(this.send).connect(reverb);
    this.audible.connect(this.meter);
    this.input.connect(this.fader);
  }

  update(track: StudioTrack, doc: StudioDoc, live: boolean) {
    const now = live ? this.ctx.currentTime : null;
    const effects = track.effectsOn ? track.effects.filter((e) => e.on && effectDef(e.type)) : [];
    const tuned = track.tune.on && track.type === "audio";
    this.delay = tuned ? tuneLatency(track.tune, this.monitored, this.ctx.sampleRate) : 0;
    const shape = `${tuned ? `tune${this.delay}|` : ""}${effects.map((e) => `${e.id}:${e.type}`).join("|")}`;
    if (shape !== this.shape) this.rebuild(track, doc, effects, shape);
    else if (this.track !== track || !live) effects.forEach((effect, i) => this.slots[i]?.node.update(effectValues(effect), now));
    if (this.tune) {
      const options = tuneOptions(track, doc, this.monitored);
      const key = JSON.stringify(options);
      if (key !== this.tuneKey) {
        this.tuneKey = key;
        this.tune.port.postMessage(options);
      }
    }
    if (!track.automation.volume?.length) setParam(this.fader.gain, dbToGain(track.volume), now);
    if (!track.automation.pan?.length) setParam(this.panner.pan, track.pan, now);
    setParam(this.send.gain, track.reverb * 0.9, now);
    const soloed = doc.tracks.some((t) => t.solo);
    setParam(this.audible.gain, track.mute || (soloed && !track.solo) ? 0 : 1, now);
    this.track = track;
  }

  private rebuild(track: StudioTrack, doc: StudioDoc, effects: StudioEffect[], shape: string) {
    this.input.disconnect();
    for (const slot of this.slots) {
      slot.node.stop?.();
      slot.node.output.disconnect();
    }
    this.dropTune();
    let tail: AudioNode = this.input;
    if (shape.startsWith("tune")) {
      const options = tuneOptions(track, doc, this.monitored);
      this.tuneKey = JSON.stringify(options);
      this.tune = worklet(this.ctx, "runo-tune", { processorOptions: options });
      tail.connect(this.tune);
      tail = this.tune;
    }
    this.slots = effects.map((effect) => {
      const node = (effectDef(effect.type) as NonNullable<ReturnType<typeof effectDef>>).build({ ctx: this.ctx, bpm: this.bpm });
      node.update(effectValues(effect), null);
      if (this.lastSync) node.sync?.(this.lastSync.time, this.lastSync.beat);
      tail.connect(node.input);
      tail = node.output;
      return { id: effect.id, type: effect.type, node, on: true };
    });
    tail.connect(this.fader);
    this.shape = shape;
  }

  private dropTune() {
    this.tune?.disconnect();
    this.tune?.port.postMessage("stop");
    this.tune = null;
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
    this.panner.pan.cancelScheduledValues(now);
  }

  automate(track: StudioTrack, fromBeat: number, toBeat: number, timeOf: (beat: number) => number, fresh: boolean) {
    for (const [key, points] of Object.entries(track.automation)) {
      if (points.length === 0) continue;
      const fader = key === "volume" ? this.fader.gain : key === "pan" ? this.panner.pan : null;
      if (fader) {
        const convert = (value: number) => (key === "volume" ? dbToGain(value) : clamp(value, -1, 1));
        const fallback = key === "volume" ? track.volume : track.pan;
        if (fresh) {
          fader.cancelScheduledValues(timeOf(fromBeat));
          fader.setValueAtTime(convert(automationAt(points, fromBeat, fallback)), timeOf(fromBeat));
        }
        for (const p of points) if (p.beat > fromBeat && p.beat < toBeat) fader.linearRampToValueAtTime(convert(p.value), timeOf(p.beat));
        fader.linearRampToValueAtTime(convert(automationAt(points, toBeat, fallback)), timeOf(toBeat));
        continue;
      }
      const [, effectId, param] = key.split(":");
      const effect = track.effects.find((e) => e.id === effectId);
      const slot = this.slots.find((s) => s.id === effectId);
      if (!effect || !slot || !param) continue;
      const steps = Math.max(1, Math.ceil((toBeat - fromBeat) * 8));
      for (let i = 0; i < steps; i++) {
        const beat = fromBeat + ((toBeat - fromBeat) * i) / steps;
        slot.node.update({ ...effectValues(effect), [param]: automationAt(points, beat, effect.params[param] ?? 0) }, timeOf(beat));
      }
    }
  }

  level() {
    this.meter.getFloatTimeDomainData(this.meterData);
    let peak = 0;
    for (const x of this.meterData) peak = Math.max(peak, Math.abs(x));
    return peak;
  }

  dispose() {
    for (const slot of this.slots) slot.node.stop?.();
    this.dropTune();
    this.input.disconnect();
    this.audible.disconnect();
  }
}

export type MasterLook = { id: string; name: string; blurb: string; tone: [low: number, mud: number, presence: number, air: number]; drive: number; width: number; warmth: number };

export const masterLooks: MasterLook[] = [
  { id: "balanced", name: "Balanced", blurb: "A bit of everything.", tone: [1, -1, 0.8, 1.2], drive: 5, width: 1.05, warmth: 0.1 },
  { id: "loud", name: "Loud", blurb: "Pushed hard for energy.", tone: [1.8, -1.6, 1.6, 1.6], drive: 9, width: 1.05, warmth: 0.25 },
  { id: "bright", name: "Bright", blurb: "Clear and open.", tone: [0, -1.8, 1.4, 3.4], drive: 5, width: 1.1, warmth: 0 },
  { id: "warm", name: "Warm", blurb: "Thick and soft on top.", tone: [2.4, 0.6, -0.6, -1.4], drive: 5, width: 1, warmth: 0.6 },
  { id: "gentle", name: "Gentle", blurb: "Barely touched.", tone: [0.4, -0.4, 0.3, 0.6], drive: 2.5, width: 1, warmth: 0 },
  { id: "wide", name: "Wide", blurb: "Spread out to the sides.", tone: [0.8, -1.2, 0.6, 2], drive: 5, width: 1.4, warmth: 0.1 },
  { id: "deep", name: "Deep", blurb: "Heavy lows, big and slow.", tone: [3.6, -1, 0.2, 0.8], drive: 5.5, width: 1.15, warmth: 0.3 },
  { id: "tight", name: "Tight", blurb: "Controlled lows, sharp hits.", tone: [-0.6, -2.4, 2, 1.4], drive: 6.5, width: 1, warmth: 0.05 },
];

export class MasterStrip {
  readonly input: GainNode;
  readonly reverb: GainNode;
  readonly output: GainNode;
  private tones: BiquadFilterNode[];
  private eq: BiquadFilterNode[];
  private glue: AudioWorkletNode;
  private warmth: FxNode;
  private width: FxNode;
  private limiter: AudioWorkletNode;
  private meters: [AnalyserNode, AnalyserNode];
  private meterData = new Float32Array(1024);

  constructor(private ctx: BaseAudioContext, destination: AudioNode) {
    const env = { ctx, bpm: () => 120 };
    this.input = gainNode(ctx);
    this.reverb = gainNode(ctx);
    const space = convolver(ctx);
    space.buffer = impulse(ctx, 1.9, 0.65);
    this.reverb.connect(filterNode(ctx, "highpass", 180)).connect(space).connect(this.input);
    this.eq = [filterNode(ctx, "lowshelf", 140), filterNode(ctx, "peaking", 1200, 0.6), filterNode(ctx, "highshelf", 5200)];
    this.tones = [filterNode(ctx, "lowshelf", 95), filterNode(ctx, "peaking", 330, 0.9), filterNode(ctx, "peaking", 3200, 0.7), filterNode(ctx, "highshelf", 9500)];
    this.glue = worklet(ctx, "runo-dynamics");
    this.warmth = (effectDef("warmth") as NonNullable<ReturnType<typeof effectDef>>).build(env);
    this.width = (effectDef("width") as NonNullable<ReturnType<typeof effectDef>>).build(env);
    this.limiter = worklet(ctx, "runo-limiter");
    this.output = gainNode(ctx);
    chain(this.input, ...this.eq, ...this.tones, this.warmth.input);
    this.warmth.output.connect(this.glue).connect(this.width.input);
    this.width.output.connect(this.output).connect(this.limiter).connect(destination);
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
    const look = masterLooks.find((l) => l.id === master.preset);
    const strength = look ? 0.4 + master.intensity * 1.2 : 0;
    this.tones.forEach((node, i) => setParam(node.gain, (look?.tone[i] ?? 0) * strength, now));
    [master.low, master.mid, master.high].forEach((gain, i) => setParam((this.eq[i] as BiquadFilterNode).gain, master.eqOn ? gain : 0, now));
    this.warmth.update({ amount: (look?.warmth ?? 0) * 50 * strength }, now);
    this.width.update({ width: look ? 100 + (look.width - 1) * 100 * strength : 100 }, now);
    workletParam(this.glue, "threshold", look ? -14 - 6 * strength : 0, now);
    workletParam(this.glue, "ratio", look ? 1.4 + 0.8 * strength : 1, now);
    workletParam(this.glue, "attack", 0.025, now);
    workletParam(this.glue, "release", 0.2, now);
    workletParam(this.glue, "makeup", look ? look.drive * strength * 0.55 : 0, now);
    workletParam(this.limiter, "drive", look ? look.drive * strength * 0.45 : 0, now);
    workletParam(this.limiter, "ceiling", look ? -1 : -0.3, now);
    setParam(this.output.gain, dbToGain(master.volume), now);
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
