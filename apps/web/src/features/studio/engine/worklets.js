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

const slim = 4;
const slimWindow = 512;

class Tune extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.apply(processorOptions);
    this.port.onmessage = (e) => this.apply(e.data);
    this.lines = [new Line(16384), new Line(16384)];
    this.voices = [];
    this.mono = new Line(16384);
    this.slimData = new Float32Array(2048);
    this.slimAt = 0;
    this.sum = 0;
    this.count = 0;
    this.period = 0;
    this.target = null;
    this.note = 0;
    this.shift = 0;
    this.wander = 0;
  }
  apply({ notes, amount, voices, shift }) {
    this.allowed = notes;
    this.amount = amount;
    this.spec = voices;
    this.offset = shift ?? 0;
    const tau = 0.18 * Math.pow(1 - amount, 1.5);
    this.glide = tau < 0.002 ? 0.02 : 1 - coef(tau);
  }
  detect() {
    const at = (k) => this.slimData[(this.slimAt - 1 - k + 4096) & 2047];
    let energy = 0;
    for (let k = 0; k < slimWindow; k++) energy += at(k) ** 2;
    if (energy / slimWindow < 1e-6) return 0;
    const rate = sampleRate / slim;
    const minLag = Math.floor(rate / 1000);
    const maxLag = Math.floor(rate / 70);
    let running = 0;
    let best = 0;
    let bestValue = 1;
    let previous = 1;
    for (let lag = 1; lag <= maxLag; lag++) {
      let d = 0;
      for (let k = 0; k < slimWindow; k++) d += (at(k) - at(k + lag)) ** 2;
      running += d;
      const value = (d * lag) / Math.max(1e-9, running);
      if (lag >= minLag) {
        if (value < bestValue) {
          bestValue = value;
          best = lag;
        }
        if (bestValue < 0.12 && value > previous) break;
      }
      previous = value;
    }
    if (bestValue > 0.3 || best === 0) return 0;
    let fine = best * slim;
    let fineValue = Infinity;
    const values = new Map();
    for (let lag = best * slim - slim; lag <= best * slim + slim; lag++) {
      let d = 0;
      for (let k = 0; k < 1024; k += 2) d += (this.mono.read(k) - this.mono.read(k + lag)) ** 2;
      values.set(lag, d);
      if (d < fineValue) {
        fineValue = d;
        fine = lag;
      }
    }
    const l = values.get(fine - 1);
    const r = values.get(fine + 1);
    if (l === undefined || r === undefined) return fine;
    const bend = l + r - 2 * fineValue;
    return bend > 0 ? fine + (l - r) / (2 * bend) : fine;
  }
  nearest(note) {
    let best = null;
    for (let n = Math.floor(note) - 6; n <= Math.floor(note) + 7; n++) {
      if (!this.allowed[((n % 12) + 12) % 12]) continue;
      if (best === null || Math.abs(n - note) < Math.abs(best - note)) best = n;
    }
    if (best === null) return note;
    if (this.target !== null && this.allowed[((this.target % 12) + 12) % 12] && Math.abs(this.target - note) < Math.abs(best - note) + 0.2) return this.target;
    return best;
  }
  step(from, steps) {
    let n = from;
    let left = Math.abs(steps);
    const direction = Math.sign(steps);
    for (let guard = 0; left > 0 && guard < 48; guard++) {
      n += direction;
      if (this.allowed[((n % 12) + 12) % 12]) left--;
    }
    return n;
  }
  process([input], [output]) {
    for (let i = 0; i < output[0].length; i++) {
      const left = input[0]?.[i] ?? 0;
      const right = input[1]?.[i] ?? left;
      this.lines[0].push(left);
      this.lines[1].push(right);
      const mono = (left + right) / 2;
      this.mono.push(mono);
      this.sum += mono;
      if (++this.count % slim === 0) {
        this.slimData[this.slimAt] = this.sum / slim;
        this.slimAt = (this.slimAt + 1) & 2047;
        this.sum = 0;
      }
      if (this.count % 256 === 0) {
        const period = this.detect();
        this.period = period;
        if (period > 0) {
          this.note = 69 + 12 * Math.log2(sampleRate / period / 440);
          this.target = this.nearest(this.note);
        } else this.target = null;
      }
      const voiced = this.target !== null;
      const wanted = voiced ? (this.target - this.note) * Math.min(1, this.amount * 1.25) : 0;
      this.shift += (wanted - this.shift) * (voiced ? this.glide : 0.002);
      const period = voiced ? this.period : sampleRate / 200;
      const window = 2 * period * Math.max(1, Math.ceil((sampleRate * 0.009) / period));
      const out = [0, 0];
      for (let v = 0; v < this.spec.length; v++) {
        const voice = this.spec[v];
        const shifters = (this.voices[v] ??= [new Shifter(), new Shifter()]);
        let semitones = this.shift + (voice.semitones ?? 0) + this.offset;
        if (voice.steps && voiced) semitones += this.step(this.target, voice.steps) - this.target;
        if (voice.detune) semitones += (voice.detune / 100) * (1 + 0.3 * Math.sin(this.count / (sampleRate * 0.31) + v));
        let ratio = Math.pow(2, semitones / 12);
        if (Math.abs(ratio - 1) < 0.0005 && shifters[0].phase > 0.01 && shifters[0].phase < 0.99) ratio = 1.004;
        const pan = voice.pan ?? 0;
        for (let c = 0; c < 2; c++) out[c] += shifters[c].next(this.lines[c], ratio, window) * voice.gain * (c === 0 ? Math.min(1, 1 - pan) : Math.min(1, 1 + pan));
      }
      if (output.length === 1) output[0][i] = (out[0] + out[1]) / 2;
      else {
        output[0][i] = out[0];
        output[1][i] = out[1];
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
registerProcessor("runo-tune", Tune);
registerProcessor("runo-capture", Capture);
