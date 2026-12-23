const db = (x) => 20 * Math.log10(Math.max(1e-7, x));
const lin = (x) => Math.pow(10, x / 20);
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
    const ratio = p.ratio[0];
    const knee = p.knee[0];
    const attack = coef(p.attack[0]);
    const release = coef(p.release[0]);
    const makeup = lin(p.makeup[0]);
    const mix = p.mix[0];
    const gate = p.gate[0] > 0.5;
    const frames = output[0].length;
    for (let i = 0; i < frames; i++) {
      let peak = 0;
      for (const ch of input) peak = Math.max(peak, Math.abs(ch[i]));
      this.env = Math.max(peak, this.env * 0.9995);
      const level = db(this.env);
      let target = 0;
      if (gate) target = level < threshold ? -80 : 0;
      else {
        const over = level - threshold;
        const slope = 1 / ratio - 1;
        if (over > knee / 2) target = over * slope;
        else if (over > -knee / 2) target = (slope * (over + knee / 2) ** 2) / (2 * Math.max(0.01, knee));
      }
      const opening = gate ? target > this.gain : target < this.gain;
      const k = opening ? attack : release;
      this.gain = target + (this.gain - target) * k;
      const g = lin(this.gain) * makeup;
      for (let c = 0; c < output.length; c++) {
        const x = (input[c] ?? input[0])?.[i] ?? 0;
        output[c][i] = x * (1 - mix) + x * g * mix;
      }
    }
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
  }
  process([input], [output], p) {
    const ceiling = lin(p.ceiling[0]);
    const drive = lin(p.drive[0]);
    const release = coef(p.release[0]);
    const attack = Math.exp(-4 / this.size);
    const frames = output[0].length;
    for (let i = 0; i < frames; i++) {
      let peak = 0;
      const old = [0, 0];
      for (let c = 0; c < 2; c++) {
        const x = ((input[c] ?? input[0])?.[i] ?? 0) * drive;
        old[c] = this.lines[c][this.at];
        this.lines[c][this.at] = x;
        peak = Math.max(peak, Math.abs(x));
      }
      this.peaks[this.at] = peak;
      if (peak >= this.held) {
        this.held = peak;
        this.heldAt = this.at;
      } else if (this.heldAt === (this.at + 1) % this.size || this.heldAt === this.at) {
        this.held = 0;
        for (let k = 0; k < this.size; k++) {
          const j = (this.at + 1 + k) % this.size;
          if (this.peaks[j] >= this.held) {
            this.held = this.peaks[j];
            this.heldAt = j;
          }
        }
      }
      const target = this.held > ceiling ? ceiling / this.held : 1;
      this.gain = target + (this.gain - target) * (target < this.gain ? attack : release);
      for (let c = 0; c < output.length; c++) output[c][i] = Math.max(-ceiling, Math.min(ceiling, old[Math.min(c, 1)] * this.gain));
      this.at = (this.at + 1) % this.size;
    }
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
    for (let i = 0; i < output[0].length; i++) {
      let peak = 0;
      const highs = [0, 0];
      const dry = [0, 0];
      for (let c = 0; c < output.length; c++) {
        const x = (input[c] ?? input[0])?.[i] ?? 0;
        this.low[c] += a * (x - this.low[c]);
        this.low2[c] += a * (this.low[c] - this.low2[c]);
        dry[c] = x;
        highs[c] = x - this.low2[c];
        peak = Math.max(peak, Math.abs(highs[c]));
      }
      this.env = Math.max(peak, this.env * release);
      const cut = this.env > threshold ? 1 - Math.pow(threshold / this.env, amount) : 0;
      for (let c = 0; c < output.length; c++) output[c][i] = dry[c] - highs[c] * cut;
    }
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
    for (let i = 0; i < output[0].length; i++) {
      let peak = 1e-5;
      for (const ch of input) peak = Math.max(peak, Math.abs(ch[i]));
      this.fast = Math.max(peak, this.fast * fastDown);
      this.slow = peak + (this.slow - peak) * (peak > this.slow ? slowUp : slowDown);
      const difference = Math.max(-12, Math.min(12, db(this.fast) - db(this.slow)));
      const boost = difference > 0 ? difference * p.attack[0] : -difference * p.sustain[0];
      this.smooth += (lin(boost) - this.smooth) * 0.02;
      for (let c = 0; c < output.length; c++) output[c][i] = ((input[c] ?? input[0])?.[i] ?? 0) * this.smooth * gain;
    }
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
  }
  process([input], [output], p) {
    const ratioA = Math.pow(2, p.semitonesA[0] / 12);
    const ratioB = Math.pow(2, p.semitonesB[0] / 12);
    const window = sampleRate * 0.05;
    for (let i = 0; i < output[0].length; i++) {
      for (let c = 0; c < output.length; c++) {
        const x = (input[c] ?? input[0])?.[i] ?? 0;
        this.lines[c].push(x);
        let y = x * p.dry[0];
        if (p.gainA[0] > 0) y += this.a[c].next(this.lines[c], ratioA, window) * p.gainA[0];
        if (p.gainB[0] > 0) y += this.b[c].next(this.lines[c], ratioB, window) * p.gainB[0];
        output[c][i] = y;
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
