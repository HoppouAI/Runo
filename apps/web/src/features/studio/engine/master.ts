import type { StudioMaster } from "@runo/shared";
import { dbToGain } from "../model";
import { effectDef } from "./effects";
import { chain, convolver, filterNode, gainNode, impulse, limiterLag, setParam, shaperLag, worklet, workletParam, type FxNode } from "./fx-core";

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

export const buildFx = (type: string, ctx: BaseAudioContext) => (effectDef(type) as NonNullable<ReturnType<typeof effectDef>>).build({ ctx, bpm: () => 120, key: () => ({ root: 0, mask: 4095 }) });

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
