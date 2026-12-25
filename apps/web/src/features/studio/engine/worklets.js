const db = (x) => 20 * Math.log10(Math.max(1e-7, x));
const lin = (x) => Math.pow(10, x / 20);
const toLog = Math.LN10 / 20;
const coef = (seconds) => Math.exp(-1 / (Math.max(0.0001, seconds) * sampleRate));
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });

class Dynamics extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("threshold", -20, -80, 0), param("ratio", 3, 1, 40), param("knee", 6, 0, 24), param("attack", 0.01, 0.0001, 1), param("release", 0.15, 0.005, 3), param("makeup", 0, -24, 36), param("mix", 1, 0, 1), param("gate", 0, 0, 1)];
  }
  constructor() {
    super();
    this.env = 0;
    this.gain = 0;
  }
  process([input], [output], p) {
    const threshold = p.threshold[0];
    const slope = 1 / p.ratio[0] - 1;
    const knee = p.knee[0];
    const half = knee / 2;
    const attack = coef(p.attack[0]);
    const release = coef(p.release[0]);
    const makeup = lin(p.makeup[0]);
    const mix = p.mix[0];
    const gate = p.gate[0] > 0.5;
    const edge = gate ? lin(threshold) : lin(threshold - half);
    const frames = output[0].length;
    const [left, right = left] = input;
    let { env, gain } = this;
    if (!left) {
      env *= Math.pow(0.9995, frames);
      const target = gate && env < edge ? -80 : 0;
      this.env = env;
      this.gain = target + (gain - target) * Math.pow(target > gain === gate ? attack : release, frames);
      return true;
    }
    const [a, b] = output;
    for (let i = 0; i < frames; i++) {
      const l = left[i];
      const r = right[i];
      env = Math.max(Math.abs(l), Math.abs(r), env * 0.9995);
      let target = 0;
      if (gate) target = env < edge ? -80 : 0;
      else if (env > edge) {
        const over = db(env) - threshold;
        target = over > half ? over * slope : (slope * (over + half) ** 2) / (2 * Math.max(0.01, knee));
      }
      const opening = gate ? target > gain : target < gain;
      gain = target + (gain - target) * (opening ? attack : release);
      if (gain > -1e-6 && gain < 1e-6) gain = 0;
      const g = 1 - mix + (gain === 0 ? makeup : Math.exp(gain * toLog) * makeup) * mix;
      a[i] = l * g;
      if (b) b[i] = r * g;
    }
    this.env = env;
    this.gain = gain;
    return true;
  }
}

class Limiter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("ceiling", -1, -24, 0), param("drive", 0, -12, 36), param("release", 0.08, 0.005, 1)];
  }
  constructor() {
    super();
    this.size = Math.max(32, Math.round(sampleRate * 0.003));
    this.lines = [new Float32Array(this.size), new Float32Array(this.size)];
    this.peaks = new Float32Array(this.size);
    this.at = 0;
    this.gain = 1;
    this.held = 0;
    this.heldAt = 0;
    this.quiet = 0;
  }
  process([input], [output], p) {
    const ceiling = lin(p.ceiling[0]);
    const drive = lin(p.drive[0]);
    const release = coef(p.release[0]);
    const { size, peaks } = this;
    const attack = Math.exp(-4 / size);
    const frames = output[0].length;
    const [left, right = left] = input;
    this.quiet = left ? 0 : this.quiet + frames;
    if (this.quiet > size * 2) {
      this.gain = 1 + (this.gain - 1) * Math.pow(release, frames);
      return true;
    }
    const [first, second] = this.lines;
    const [a, b] = output;
    let { at, gain, held, heldAt } = this;
    for (let i = 0; i < frames; i++) {
      const l = left ? left[i] * drive : 0;
      const r = left ? right[i] * drive : 0;
      const oldL = first[at];
      const oldR = second[at];
      first[at] = l;
      second[at] = r;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      peaks[at] = peak;
      const next = at + 1 === size ? 0 : at + 1;
      if (peak >= held) {
        held = peak;
        heldAt = at;
      } else if (heldAt === next || heldAt === at) {
        held = 0;
        for (let k = 0, j = next; k < size; k++) {
          if (peaks[j] >= held) {
            held = peaks[j];
            heldAt = j;
          }
          j = j + 1 === size ? 0 : j + 1;
        }
      }
      const target = held > ceiling ? ceiling / held : 1;
      gain = target + (gain - target) * (target < gain ? attack : release);
      a[i] = Math.max(-ceiling, Math.min(ceiling, oldL * gain));
      if (b) b[i] = Math.max(-ceiling, Math.min(ceiling, oldR * gain));
      at = next;
    }
    Object.assign(this, { at, gain, held, heldAt });
    return true;
  }
}

class Crush extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("bits", 8, 1, 16), param("rate", 0.3, 0.01, 1), param("mix", 1, 0, 1)];
  }
  constructor() {
    super();
    this.phase = 1;
    this.hold = [0, 0];
  }
  process([input], [output], p) {
    const levels = Math.pow(2, p.bits[0] - 1);
    const rate = p.rate[0];
    const mix = p.mix[0];
    for (let i = 0; i < output[0].length; i++) {
      this.phase += rate;
      const take = this.phase >= 1;
      if (take) this.phase -= 1;
      for (let c = 0; c < output.length; c++) {
        const x = (input[c] ?? input[0])?.[i] ?? 0;
        if (take) this.hold[c] = Math.round(x * levels) / levels;
        output[c][i] = x * (1 - mix) + this.hold[c] * mix;
      }
    }
    return true;
  }
}

class DeEss extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("frequency", 5500, 2000, 12000), param("threshold", -30, -60, 0), param("amount", 0.6, 0, 1)];
  }
  constructor() {
    super();
    this.low = [0, 0];
    this.low2 = [0, 0];
    this.env = 0;
  }
  process([input], [output], p) {
    const a = 1 - Math.exp((-2 * Math.PI * p.frequency[0]) / sampleRate);
    const threshold = lin(p.threshold[0]);
    const amount = p.amount[0];
    const release = coef(0.05);
    const frames = output[0].length;
    const [left, right = left] = input;
    if (!left) {
      this.env *= Math.pow(release, frames);
      this.low.fill(0);
      this.low2.fill(0);
      return true;
    }
    const [outL, outR] = output;
    let { env } = this;
    let [lowL, lowR] = this.low;
    let [deepL, deepR] = this.low2;
    for (let i = 0; i < frames; i++) {
      const l = left[i];
      const r = right[i];
      lowL += a * (l - lowL);
      lowR += a * (r - lowR);
      deepL += a * (lowL - deepL);
      deepR += a * (lowR - deepR);
      const highL = l - deepL;
      const highR = r - deepR;
      env = Math.max(Math.abs(highL), Math.abs(highR), env * release);
      const cut = env > threshold ? 1 - Math.pow(threshold / env, amount) : 0;
      outL[i] = l - highL * cut;
      if (outR) outR[i] = r - highR * cut;
    }
    this.env = env;
    this.low = [lowL, lowR];
    this.low2 = [deepL, deepR];
    return true;
  }
}

class Transient extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("attack", 0, -1, 1), param("sustain", 0, -1, 1), param("gain", 0, -24, 24)];
  }
  constructor() {
    super();
    this.fast = 0;
    this.slow = 0;
    this.smooth = 1;
  }
  process([input], [output], p) {
    const gain = lin(p.gain[0]);
    const fastDown = coef(0.02);
    const slowUp = coef(0.03);
    const slowDown = coef(0.3);
    const attack = p.attack[0] * toLog;
    const sustain = p.sustain[0] * toLog;
    const frames = output[0].length;
    const [left, right = left] = input;
    let { fast, slow, smooth } = this;
    if (!left) {
      this.fast = Math.max(1e-5, fast * Math.pow(fastDown, frames));
      this.slow = 1e-5 + (slow - 1e-5) * Math.pow(slowDown, frames);
      this.smooth = 1 + (smooth - 1) * Math.pow(0.98, frames);
      return true;
    }
    const [a, b] = output;
    for (let i = 0; i < frames; i++) {
      const l = left[i];
      const r = right[i];
      const peak = Math.max(1e-5, Math.abs(l), Math.abs(r));
      fast = Math.max(peak, fast * fastDown);
      slow = peak + (slow - peak) * (peak > slow ? slowUp : slowDown);
      const difference = Math.max(-12, Math.min(12, db(fast / slow)));
      smooth += (Math.exp(difference > 0 ? difference * attack : -difference * sustain) - smooth) * 0.02;
      a[i] = l * smooth * gain;
      if (b) b[i] = r * smooth * gain;
    }
    Object.assign(this, { fast, slow, smooth });
    return true;
  }
}

class Line {
  constructor(size) {
    this.data = new Float32Array(size);
    this.mask = size - 1;
    this.at = 0;
  }
  push(x) {
    this.data[this.at] = x;
    this.at = (this.at + 1) & this.mask;
  }
  read(delay) {
    const pos = this.at - 1 - delay + this.data.length;
    const i = Math.floor(pos);
    const f = pos - i;
    const a = this.data[i & this.mask];
    return a + (this.data[(i + 1) & this.mask] - a) * f;
  }
}

class Shifter {
  constructor() {
    this.phase = 0;
    this.window = sampleRate * 0.04;
  }
  next(line, ratio, target) {
    this.window += (target - this.window) * 0.0005;
    this.phase += (1 - ratio) / this.window;
    this.phase -= Math.floor(this.phase);
    const other = this.phase >= 0.5 ? this.phase - 0.5 : this.phase + 0.5;
    const w = Math.sin(Math.PI * this.phase) ** 2;
    return line.read(this.phase * this.window) * w + line.read(other * this.window) * (1 - w);
  }
}

class Shift extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("semitonesA", 0, -24, 24), param("semitonesB", 0, -24, 24), param("gainA", 1, 0, 1), param("gainB", 0, 0, 1), param("dry", 0, 0, 1)];
  }
  constructor() {
    super();
    this.lines = [new Line(16384), new Line(16384)];
    this.a = [new Shifter(), new Shifter()];
    this.b = [new Shifter(), new Shifter()];
    this.quiet = 0;
  }
  process([input], [output], p) {
    const ratioA = Math.pow(2, p.semitonesA[0] / 12);
    const ratioB = Math.pow(2, p.semitonesB[0] / 12);
    const gainA = p.gainA[0];
    const gainB = p.gainB[0];
    const dry = p.dry[0];
    const window = sampleRate * 0.05;
    const frames = output[0].length;
    this.quiet = input.length > 0 ? 0 : this.quiet + frames;
    if (this.quiet > 20000) return true;
    for (let c = 0; c < output.length; c++) {
      const from = input[c] ?? input[0];
      const out = output[c];
      const line = this.lines[c];
      const [a, b] = [this.a[c], this.b[c]];
      for (let i = 0; i < frames; i++) {
        const x = from ? from[i] : 0;
        line.push(x);
        let y = x * dry;
        if (gainA > 0) y += a.next(line, ratioA, window) * gainA;
        if (gainB > 0) y += b.next(line, ratioB, window) * gainB;
        out[i] = y;
      }
    }
    return true;
  }
}

class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = true;
    this.port.onmessage = () => {
      this.on = false;
    };
  }
  process([input]) {
    if (input.length > 0) this.port.postMessage({ frame: currentFrame, channels: input.map((c) => c.slice()) });
    return this.on;
  }
}

registerProcessor("runo-dynamics", Dynamics);
registerProcessor("runo-limiter", Limiter);
registerProcessor("runo-crush", Crush);
registerProcessor("runo-deess", DeEss);
registerProcessor("runo-transient", Transient);
registerProcessor("runo-shift", Shift);
registerProcessor("runo-capture", Capture);
