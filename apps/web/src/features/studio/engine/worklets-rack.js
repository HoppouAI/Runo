const lin = (x) => Math.pow(10, x / 20);
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });

class Part extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gone = false;
    this.port.onmessage = () => {
      this.gone = true;
    };
  }
}

class Biquad {
  constructor() {
    this.c = new Float64Array(5);
    this.s = new Float64Array(4);
    this.key = "";
  }
  set(type, frequency, q, gain = 0) {
    const key = `${type}${frequency}|${q}|${gain}`;
    if (key === this.key) return;
    this.key = key;
    const w = (2 * Math.PI * Math.min(frequency, sampleRate * 0.49)) / sampleRate;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const a = Math.pow(10, gain / 40);
    const low = type === "low";
    const edge = (low ? 1 - cos : 1 + cos) / 2;
    const b = type === "bell" ? [1 + alpha * a, -2 * cos, 1 - alpha * a] : [edge, low ? 2 * edge : -2 * edge, edge];
    const spread = type === "bell" ? alpha / a : alpha;
    const scale = 1 + spread;
    this.c.set([b[0] / scale, b[1] / scale, b[2] / scale, (-2 * cos) / scale, (1 - spread) / scale]);
  }
  run(x, side) {
    const { c, s } = this;
    const y = c[0] * x + s[side];
    s[side] = c[1] * x - c[3] * y + s[side + 2];
    s[side + 2] = c[2] * x - c[4] * y;
    return y;
  }
}

function between(x, stops) {
  const i = Math.max(1, stops.findIndex(([at]) => at >= x));
  const [a, low] = stops[i - 1];
  const [b, high] = stops[i];
  return low + ((high - low) * (x - a)) / (b - a);
}

const lines = 16;
const ring = 32768;

class Hall extends Part {
  static get parameterDescriptors() {
    return [param("size", 5, 0, 10), param("color", 5, 0, 10), param("wet", 0.5, 0, 2), param("dry", 1, 0, 1)];
  }
  constructor() {
    super();
    this.data = new Float32Array(lines * ring);
    this.reach = new Float64Array(lines);
    this.early = new Int32Array(lines);
    this.keep = new Float64Array(lines);
    this.low = new Float64Array(lines);
    this.mix = new Float64Array(lines);
    this.smear = [142, 107, 379, 277].map((n, i) => ({ data: new Float32Array(Math.round((n * sampleRate) / 29761)), at: 0, gain: i < 2 ? 0.7 : 0.6 }));
    this.at = 0;
    this.edge = 0;
    this.airL = 0;
    this.airR = 0;
    this.quiet = 1e9;
    this.look = "";
  }
  shape(size, color) {
    const look = `${size}|${color}`;
    if (look === this.look) return;
    this.look = look;
    const loop = 0.0586 + 0.0163 * size;
    this.tail = between(size, [[0, 0.22], [1, 1.55], [2, 3.1], [3, 5.1], [5, 10.2], [6, 13.5], [8, 21], [10, 29]]);
    for (let i = 0; i < lines; i++) {
      const seconds = loop * (0.5 + ((i * 7) % lines) / lines + 0.031 * Math.sin(i * 2.4));
      this.reach[i] = Math.min(ring - 2, Math.round(seconds * sampleRate));
      this.early[i] = Math.round((0.003 + loop * 0.52 * Math.pow((i + 0.35) / lines, 0.9)) * sampleRate);
      this.keep[i] = Math.pow(10, (-3 * this.reach[i]) / sampleRate / this.tail);
    }
    this.damp = 1 - Math.exp((-2 * Math.PI * (2500 + 760 * color)) / sampleRate);
    this.cut = 1 - Math.exp((-2 * Math.PI * Math.max(5, 120 * color)) / sampleRate);
    this.late = lin(between(size, [[0, 5.2], [1, -12.8], [2, -17], [5, -16.4], [10, -13]]));
    this.near = lin(between(size, [[0, -30], [1, 3], [2, 9.2], [5, 9.8], [10, 6.8]]));
    this.top = 1 - Math.exp((-2 * Math.PI * 9500) / sampleRate);
  }
  process([input], [output], p) {
    this.shape(p.size[0], p.color[0]);
    const frames = output[0].length;
    const [left, right = left] = input;
    this.quiet = left ? 0 : this.quiet + frames;
    if (this.quiet > (this.tail * 1.4 + 0.5) * sampleRate) return !this.gone;
    const { data, reach, early, keep, low, mix, smear, damp, cut } = this;
    const [outL, outR] = output;
    const dry = p.dry[0];
    const wet = p.wet[0] * 0.5 * this.late;
    const near = 0.62 * this.near;
    const mask = ring - 1;
    for (let k = 0; k < frames; k++) {
      const l = left ? left[k] : 0;
      const r = left ? right[k] : 0;
      const x = (l + r) * 0.5;
      this.edge += cut * (x - this.edge);
      let send = x - this.edge;
      for (const part of smear) {
        const held = part.data[part.at];
        const fresh = send - part.gain * held;
        part.data[part.at] = fresh;
        part.at = part.at + 1 === part.data.length ? 0 : part.at + 1;
        send = held + part.gain * fresh;
      }
      let sumL = 0;
      let sumR = 0;
      let nearL = 0;
      let nearR = 0;
      for (let i = 0; i < lines; i++) {
        const base = i * ring;
        const old = data[base + ((this.at - reach[i]) & mask)];
        low[i] += damp * (old - low[i]);
        const v = low[i] * keep[i];
        mix[i] = v;
        const heard = data[base + ((this.at - early[i]) & mask)] * near;
        const sign = i & 4 ? -1 : 1;
        if (i & 1) {
          sumR += sign * v;
          nearR += sign * heard;
        } else {
          sumL += sign * v;
          nearL += sign * heard;
        }
      }
      this.airL += this.top * (sumL - this.airL);
      this.airR += this.top * (sumR - this.airR);
      for (let step = 1; step < lines; step <<= 1) {
        for (let i = 0; i < lines; i += step * 2) {
          for (let j = i; j < i + step; j++) {
            const a = mix[j];
            const b = mix[j + step];
            mix[j] = a + b;
            mix[j + step] = a - b;
          }
        }
      }
      for (let i = 0; i < lines; i++) data[i * ring + this.at] = mix[i] * 0.25 + (i & 2 ? -send : send) + 1e-20;
      this.at = (this.at + 1) & mask;
      outL[k] = l * dry + (this.airL + nearL) * wet;
      if (outR) outR[k] = r * dry + (this.airR + nearR) * wet;
    }
    return !this.gone;
  }
}

class Echo extends Part {
  static get parameterDescriptors() {
    return [param("time", 0.4, 0.01, 4), param("feedback", 0.3, 0, 0.95), param("low", 50, 20, 1200), param("high", 16000, 400, 20000), param("spread", 0.5, 0, 1), param("tap", 0, 0, 1), param("wet", 0.3, 0, 2), param("dry", 1, 0, 1)];
  }
  constructor() {
    super();
    this.size = 2 ** Math.ceil(Math.log2(sampleRate * 4.1));
    this.data = new Float32Array(this.size);
    this.at = 0;
    this.time = 0;
    this.high = new Biquad();
    this.low = new Biquad();
    this.quiet = 1e9;
  }
  read(back) {
    const pos = this.at - back + this.size;
    const i = Math.floor(pos);
    const a = this.data[i & (this.size - 1)];
    return a + (this.data[(i + 1) & (this.size - 1)] - a) * (pos - i);
  }
  process([input], [output], p) {
    const [left, right = left] = input;
    const [outL, outR] = output;
    const frames = outL.length;
    const feedback = p.feedback[0];
    const goal = p.time[0] * sampleRate;
    const passes = feedback > 0.01 ? Math.min(60, 1 - 4 / Math.log10(feedback)) : 1;
    this.quiet = left ? 0 : this.quiet + frames;
    if (this.quiet > goal * passes + sampleRate * 0.1) return !this.gone;
    this.high.set("high", p.low[0], 1);
    this.low.set("low", p.high[0], 1);
    const wet = p.wet[0] * 1.45;
    const dry = p.dry[0];
    const side = p.spread[0] / 2;
    const tap = p.tap[0];
    const [lateL, lateR, short] = [0.011, 0.013, 0.0454].map((s) => s * sampleRate);
    if (Math.abs(goal - this.time) > sampleRate * 0.0005) this.time = goal;
    for (let k = 0; k < frames; k++) {
      const l = left ? left[k] : 0;
      const r = left ? right[k] : 0;
      const x = this.low.run(this.high.run((l + r) * 0.5, 0), 0);
      const heard = this.read(this.time);
      this.data[this.at] = x + heard * feedback + 1e-20;
      const near = heard * (1 - side) + (tap > 0 ? this.read(short) * tap : 0);
      outL[k] = l * dry + (near + this.read(this.time + lateL) * side) * wet;
      if (outR) outR[k] = r * dry + (near + this.read(this.time + lateR) * side) * wet;
      this.at = (this.at + 1) & (this.size - 1);
    }
    return !this.gone;
  }
}

class Tilt {
  constructor() {
    this.s = new Float64Array(4);
    this.high = 1;
    this.in = 0.5;
    this.back = 0;
  }
  set(frequency, gain) {
    const k = Math.tan((Math.PI * frequency) / sampleRate);
    this.high = lin(gain);
    this.in = k / (1 + k);
    this.back = (1 - k) / (1 + k);
  }
  clear() {
    this.s.fill(0);
  }
  run(x, side) {
    const { s, high } = this;
    const low = this.in * (x + s[side]) + this.back * s[side + 2];
    s[side] = x;
    s[side + 2] = low;
    return high * x + (1 - high) * low;
  }
}

class Tape extends Part {
  static get parameterDescriptors() {
    return [param("push", 0, -24, 36), param("roof", 0.6, 0.05, 2), param("level", 0, -40, 24), param("body", 0, 0, 24), param("knee", 400, 20, 8000), param("drop", -3, -24, 0), param("rise", 2900, 20, 12000), param("lift", 1, 0, 24)];
  }
  constructor() {
    super();
    this.tilts = [new Tilt(), new Tilt(), new Tilt()];
  }
  process([input], [output], p) {
    if (input.length === 0) {
      for (const tilt of this.tilts) tilt.clear();
      return !this.gone;
    }
    const [warm, down, up] = this.tilts;
    warm.set(300, -p.body[0]);
    down.set(p.knee[0], p.drop[0]);
    up.set(p.rise[0], p.lift[0]);
    const push = lin(p.push[0]) / p.roof[0];
    const level = lin(p.level[0] + p.body[0]) * p.roof[0];
    for (let c = 0; c < output.length; c++) {
      const from = input[c] ?? input[0];
      const out = output[c];
      for (let k = 0; k < out.length; k++) {
        const x = from[k] * push;
        const size = Math.abs(x);
        out[k] = up.run(down.run(warm.run((size < 0.05 ? x : x / Math.cbrt(1 + size * size * size)) * level, c), c), c);
      }
    }
    return !this.gone;
  }
}

class Hush extends Part {
  static get parameterDescriptors() {
    return [param("threshold", -20, -60, 0), param("frequency", 9000, 1000, 16000), param("range", 0.75, 0, 0.95)];
  }
  constructor() {
    super();
    this.edge = new Biquad();
    this.env = 0;
    this.gain = 1;
  }
  process([input], [output], p) {
    this.edge.set("high", p.frequency[0] - 0.3 * Math.max(0, p.frequency[0] - 9000), 1.1);
    const threshold = lin(p.threshold[0] - 13.6);
    const range = p.range[0];
    const fall = Math.exp(-1 / (0.0019 * sampleRate));
    const down = 1 - Math.exp(-1 / (0.0001 * sampleRate));
    const up = 1 - Math.exp(-1 / (0.057 * sampleRate));
    const [left, right = left] = input;
    if (!left) {
      this.env = 0;
      return !this.gone;
    }
    const [a, b] = output;
    for (let k = 0; k < a.length; k++) {
      const l = left[k];
      const r = right[k];
      const heard = Math.abs(this.edge.run((l + r) * 0.5, 0)) + Math.abs(l + r) * 0.008;
      this.env = Math.max(heard, this.env * fall);
      const goal = this.env > threshold ? 1 - range * (1 - threshold / this.env) : 1;
      this.gain += (goal - this.gain) * (goal < this.gain ? down : up);
      a[k] = l * this.gain;
      if (b) b[k] = r * this.gain;
    }
    return !this.gone;
  }
}

const pedalBells = [96, 275, 396, 793, 1550, 3255];
const pedalWidths = [0.3, 0.23, 0.34, 0.37, 0.28, 0.34];
const travel = (x, stops) => {
  const at = Math.min(4.999, Math.abs(x) / 3);
  const i = Math.floor(at);
  return stops[i] + (stops[i + 1] - stops[i]) * (at - i);
};

class Pedal extends Part {
  static get parameterDescriptors() {
    return [...[1, 2, 3, 4, 5, 6, 7].map((n) => param(`s${n}`, 0, -15, 15)), param("level", 0, -15, 15)];
  }
  constructor() {
    super();
    this.bells = pedalBells.map(() => new Biquad());
    this.held = [0, 0, 0, 0];
  }
  process([input], [output], p) {
    this.bells.forEach((bell, i) => {
      const s = p[`s${i + 1}`][0];
      bell.set("bell", pedalBells[i], pedalWidths[i] * travel(s, [0.8, 0.865, 1, 1.216, 1.62, 2.84]), Math.sign(s) * travel(s, [0, 2.61, 4.5, 6.87, 10.5, 18.7]));
    });
    const s = p.s7[0];
    const rise = lin(travel(s, [0, 2.35, 4, 5.85, 8.6, 13.5]));
    const pole = 665 + Math.max(0, Math.abs(s) - 6) * 16.6;
    const [zero, stop] = s >= 0 ? [pole, pole * rise] : [pole * rise, pole];
    const z = Math.tan((Math.PI * zero) / sampleRate);
    const q = Math.tan((Math.PI * stop) / sampleRate);
    const top = q / z / (1 + q);
    const b0 = top * (1 + z);
    const b1 = top * (z - 1);
    const a1 = (q - 1) / (1 + q);
    const level = lin(p.level[0]);
    const { held, bells } = this;
    for (let c = 0; c < output.length; c++) {
      const from = input[c] ?? input[0];
      const out = output[c];
      for (let k = 0; k < out.length; k++) {
        let x = from ? from[k] : 0;
        for (let i = 0; i < 6; i++) x = bells[i].run(x, c);
        const y = b0 * x + held[c];
        held[c] = b1 * x - a1 * y;
        out[k] = y * level;
      }
    }
    return !this.gone;
  }
}

const steps = [-12, -7, -5, 5, 7, 12];

class Choir extends Part {
  static get parameterDescriptors() {
    return [...steps.map((_, i) => param(`v${i + 1}`, 0, 0, 1)), param("dry", 0.7, 0, 1)];
  }
  constructor() {
    super();
    this.lines = [new Float32Array(8192), new Float32Array(8192)];
    this.at = 0;
    this.phases = new Float64Array(steps.length);
    this.quiet = 0;
  }
  read(line, back) {
    const pos = this.at - back + 8192;
    const i = Math.floor(pos);
    const a = line[i & 8191];
    return a + (line[(i + 1) & 8191] - a) * (pos - i);
  }
  process([input], [output], p) {
    const frames = output[0].length;
    this.quiet = input.length > 0 ? 0 : this.quiet + frames;
    if (this.quiet > 10000) return !this.gone;
    const window = sampleRate * 0.06;
    const dry = p.dry[0];
    const gains = steps.map((_, i) => p[`v${i + 1}`][0]);
    const speeds = steps.map((s) => (1 - Math.pow(2, s / 12)) / window);
    for (let k = 0; k < frames; k++) {
      for (let c = 0; c < output.length; c++) {
        this.lines[c][this.at] = (input[c] ?? input[0])?.[k] ?? 0;
        output[c][k] = this.lines[c][this.at] * dry;
      }
      for (let i = 0; i < steps.length; i++) {
        if (gains[i] === 0) continue;
        let phase = this.phases[i] + speeds[i];
        phase -= Math.floor(phase);
        this.phases[i] = phase;
        const other = phase >= 0.5 ? phase - 0.5 : phase + 0.5;
        const w = Math.sin(Math.PI * phase) ** 2;
        for (let c = 0; c < output.length; c++) {
          const line = this.lines[c];
          output[c][k] += (this.read(line, 1 + phase * window) * w + this.read(line, 1 + other * window) * (1 - w)) * gains[i];
        }
      }
      this.at = (this.at + 1) & 8191;
    }
    return !this.gone;
  }
}

class Bounce extends Part {
  static get parameterDescriptors() {
    return [param("time", 0.4, 0.01, 4), param("gap", 0.4, 0, 4), param("feedback", 0.3, 0, 0.95), param("tone", 9000, 200, 20000), param("spread", 1, 0, 1), param("wet", 0.5, 0, 1), param("dry", 0.7, 0, 1)];
  }
  constructor() {
    super();
    this.size = 2 ** Math.ceil(Math.log2(sampleRate * 8.1));
    this.data = [new Float32Array(this.size), new Float32Array(this.size)];
    this.tone = new Biquad();
    this.at = 0;
    this.quiet = 1e9;
  }
  process([input], [output], p) {
    const [left, right = left] = input;
    const [outL, outR] = output;
    const feedback = p.feedback[0];
    const first = Math.round(p.time[0] * sampleRate);
    const second = Math.round((p.time[0] + p.gap[0]) * sampleRate);
    const passes = feedback > 0.01 ? Math.min(60, 1 - 4 / Math.log10(feedback)) : 1;
    this.quiet = left ? 0 : this.quiet + outL.length;
    if (this.quiet > second * passes + sampleRate * 0.1) return !this.gone;
    this.tone.set("low", p.tone[0], 1);
    const near = (1 + p.spread[0]) / 2;
    const [wet, dry] = [p.wet[0], p.dry[0]];
    const [a, b] = this.data;
    const mask = this.size - 1;
    for (let k = 0; k < outL.length; k++) {
      const l = left ? left[k] : 0;
      const r = left ? right[k] : 0;
      const x = (l + r) * 0.5;
      const fromA = a[(this.at - first) & mask];
      const fromB = b[(this.at - second) & mask];
      a[this.at] = this.tone.run(x + fromB * feedback, 0) + 1e-20;
      b[this.at] = this.tone.run(x + fromA * feedback, 1) + 1e-20;
      outL[k] = l * dry + (fromA * near + fromB * (1 - near)) * wet;
      if (outR) outR[k] = r * dry + (fromB * near + fromA * (1 - near)) * wet;
      this.at = (this.at + 1) & mask;
    }
    return !this.gone;
  }
}

registerProcessor("runo-bounce", Bounce);
registerProcessor("runo-hall", Hall);
registerProcessor("runo-echo", Echo);
registerProcessor("runo-tape", Tape);
registerProcessor("runo-hush", Hush);
registerProcessor("runo-pedal", Pedal);
registerProcessor("runo-choir", Choir);
