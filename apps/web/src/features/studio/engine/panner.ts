import { gainNode, setParam } from "./fx-core";

export const sideGain = (pan: number, side: 0 | 1) => {
  const angle = ((pan + 1) * Math.PI) / 4;
  return Math.SQRT2 * (side === 0 ? Math.cos(angle) : Math.sin(angle));
};

export class Panner {
  readonly input: GainNode;
  readonly output: ChannelMergerNode;
  readonly sides: [AudioParam, AudioParam];

  constructor(ctx: BaseAudioContext) {
    this.input = gainNode(ctx);
    this.input.channelCount = 2;
    this.input.channelCountMode = "explicit";
    this.output = ctx.createChannelMerger(2);
    const split = ctx.createChannelSplitter(2);
    this.input.connect(split);
    this.sides = [0, 1].map((side) => {
      const gain = gainNode(ctx);
      split.connect(gain, side).connect(this.output, 0, side);
      return gain.gain;
    }) as [AudioParam, AudioParam];
  }

  set(pan: number, now: number | null) {
    setParam(this.sides[0], sideGain(pan, 0), now);
    setParam(this.sides[1], sideGain(pan, 1), now);
  }
}
