const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });
const pole = (hertz) => 1 - Math.exp((-2 * Math.PI * Math.min(hertz, sampleRate * 0.45)) / sampleRate);
const pace = (seconds) => 1 - Math.exp(-1 / (Math.max(0.0001, seconds) * sampleRate));
const gainOf = (db) => Math.pow(10, db / 20);

class Pass {
  constructor() {
    this.a = 0;
    this.b = 0;
  }
  low(x, k) {
    this.a += k * (x - this.a);
    this.b += k * (this.a - this.b);
    return this.b;
  }
}

class Worker extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gone = false;
    this.port.onmessage = () => {
      this.gone = true;
    };
  }
}

const clips = [
  (x) => Math.max(-1, Math.min(1, x)),
  (x) => Math.tanh(x),
  (x) => Math.sin(Math.max(-40, Math.min(40, x)) * 1.2),
  (x) => x - 2 * Math.floor((x + 1) / 2),
  (x) => (x > 0 ? Math.min(1, x) : Math.max(-0.35, x * 0.6)),
];

class Blowout extends Worker {
  static get parameterDescriptors() {
    return [param("drive", 18, 0, 48), param("kind", 0, 0, 4), param("bass", 0.5, 0, 1), param("split", 120, 40, 400), param("tone", 9000, 800, 20000), param("fizz", 0, 0, 1), param("gate", -70, -80, -10), param("output", -6, -36, 12), param("mix", 1, 0, 1)];
  }
  constructor() {
    super();
    this.lows = [new Pass(), new Pass()];
    this.tops = [new Pass(), new Pass()];
    this.old = [0, 0];
    this.drift = [0, 0];
    this.loud = 0;
    this.open = 0;
  }
  process([input], [output], p) {
    if (input.length === 0) return !this.gone;
    const clip = clips[Math.round(p.kind[0])] ?? clips[0];
    const push = gainOf(p.drive[0]);
    const even = Math.pow(push, -0.12);
    const under = pole(p.split[0]);
    const top = pole(p.tone[0]);
    const drain = pole(12);
    const out = gainOf(p.output[0]);
    const floor = gainOf(p.gate[0]);
    const closes = p.gate[0] > -79;
    const [mix, bass, fizz] = [p.mix[0], p.bass[0], p.fizz[0]];
    for (let k = 0; k < output[0].length; k++) {
      const size = Math.max(Math.abs(input[0][k]), Math.abs((input[1] ?? input[0])[k]));
      this.loud += (size - this.loud) * (size > this.loud ? 0.05 : 0.0006);
      this.open += ((!closes || this.loud > floor ? 1 : 0) - this.open) * 0.004;
      for (let c = 0; c < output.length; c++) {
        const x = (input[c] ?? input[0])[k];
        const low = this.lows[c].low(x, under);
        const feed = (x - low * bass) * push;
        const y = (clip((feed + this.old[c]) * 0.5) + clip(feed)) * 0.5;
        this.old[c] = feed;
        this.drift[c] += drain * (y - this.drift[c]);
        const flat = y - this.drift[c];
        const smooth = this.tops[c].low(flat, top);
        const hot = smooth + (flat - smooth) * fizz;
        output[c][k] = x * (1 - mix) + (hot * even * this.open + low * bass) * out * mix;
      }
    }
    return !this.gone;
  }
}

class Squash extends Worker {
  static get parameterDescriptors() {
    return [param("depth", 0.6, 0, 1), param("up", 1, 0, 1), param("down", 1, 0, 1), param("time", 1, 0.1, 10), param("low", 0, -18, 18), param("mid", 0, -18, 18), param("high", 0, -18, 18), param("lowsplit", 120, 40, 500), param("highsplit", 2500, 800, 8000), param("input", 0, -24, 24), param("output", 0, -24, 24), param("mix", 1, 0, 1)];
  }
  constructor() {
    super();
    this.one = [new Pass(), new Pass()];
    this.two = [new Pass(), new Pass()];
    this.levels = [0, 0, 0];
    this.gains = [1, 1, 1];
    this.bands = [new Float64Array(3), new Float64Array(3)];
  }
  process([input], [output], p) {
    if (input.length === 0) return !this.gone;
    const [first, second] = [pole(p.lowsplit[0]), pole(p.highsplit[0])];
    const { bands, levels, gains } = this;
    const time = p.time[0];
    const rise = [0.008, 0.004, 0.0015].map((s) => pace(s * time));
    const fall = [0.14, 0.12, 0.09].map((s) => pace(s * time));
    const trims = [p.low[0], p.mid[0], p.high[0]].map(gainOf);
    const drive = gainOf(p.input[0]);
    const out = gainOf(p.output[0]);
    const [mix, depth, up, down] = [p.mix[0], p.depth[0], p.up[0], p.down[0]];
    for (let k = 0; k < output[0].length; k++) {
      for (let c = 0; c < 2; c++) {
        const x = (input[c] ?? input[0])[k] * drive;
        const low = this.one[c].low(x, first);
        const rest = x - low;
        const mid = this.two[c].low(rest, second);
        bands[c][0] = low;
        bands[c][1] = mid;
        bands[c][2] = rest - mid;
      }
      for (let b = 0; b < 3; b++) {
        const size = Math.max(Math.abs(bands[0][b]), Math.abs(bands[1][b]));
        levels[b] += (size - levels[b]) * (size > levels[b] ? rise[b] : fall[b]);
        if (k % 8 === 0) {
          const db = 20 * Math.log10(levels[b] + 1e-7);
          const above = Math.max(0, db + 26) * 0.85 * down;
          const below = db > -70 ? Math.max(0, Math.min(36, -34 - db)) * 0.62 * up * Math.min(1, (db + 70) / 14) : 0;
          this.goals ??= [1, 1, 1];
          this.goals[b] = gainOf((below - above + 9 * down) * depth);
        }
        gains[b] += (this.goals[b] - gains[b]) * 0.04;
      }
      for (let c = 0; c < output.length; c++) {
        const x = (input[c] ?? input[0])[k];
        let y = 0;
        for (let b = 0; b < 3; b++) y += bands[c][b] * gains[b] * trims[b];
        output[c][k] = x * (1 - mix) + y * out * mix;
      }
    }
    return !this.gone;
  }
}

registerProcessor("runo-blowout", Blowout);
registerProcessor("runo-squash", Squash);
