import { gainNode } from "./fx-core";

const loudness = 0.6;

export class Clicks {
  private playing: AudioScheduledSourceNode[] = [];
  private out: GainNode;

  constructor(
    private ctx: AudioContext,
    into: AudioNode,
  ) {
    this.out = gainNode(ctx, loudness);
    this.out.connect(into);
  }

  level(gain: number) {
    this.out.gain.value = loudness * gain;
  }

  add(time: number, strong: boolean) {
    const osc = this.ctx.createOscillator();
    const g = gainNode(this.ctx, 0);
    osc.type = "triangle";
    osc.frequency.value = strong ? 1760 : 1175;
    g.gain.setValueAtTime(strong ? 0.8 : 0.5, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(g).connect(this.out);
    osc.start(time);
    osc.stop(time + 0.06);
    this.playing.push(osc);
    osc.onended = () => {
      this.playing = this.playing.filter((c) => c !== osc);
      g.disconnect();
    };
  }

  clear() {
    for (const click of this.playing) click.stop();
    this.playing = [];
  }
}
