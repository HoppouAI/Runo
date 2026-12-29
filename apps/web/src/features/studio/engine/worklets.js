const db = (x) => 20 * Math.log10(Math.max(1e-7, x));
const lin = (x) => Math.pow(10, x / 20);
const toLog = Math.LN10 / 20;
const coef = (seconds) => Math.exp(-1 / (Math.max(0.0001, seconds) * sampleRate));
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

class Dynamics extends Part {
  static get parameterDescriptors() {
    return [param("threshold", -20, -90, 0), param("ratio", 3, 1, 40), param("knee", 6, 0, 24), param("attack", 0.01, 0.0001, 1), param("release", 0.15, 0.005, 3), param("makeup", 0, -24, 36), param("mix", 1, 0, 1), param("gate", 0, 0, 1), param("soft", 0, 0, 1), param("glide", 0, 0, 1)];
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
    const soft = p.soft[0];
    const clear = threshold * 0.64;
    const full = lin(clear);
    const glide = p.glide[0] > 0.5 && !gate;
    const frames = output[0].length;
    const [left, right = left] = input;
    let { env, gain } = this;
    if (!left) {
      env *= Math.pow(glide ? release : 0.9995, frames);
      const target = gate && env < edge ? -80 : 0;
      this.env = env;
      this.gain = target + (gain - target) * Math.pow(target > gain === gate ? attack : release, frames);
      return !this.gone;
    }
    const [a, b] = output;
    for (let i = 0; i < frames; i++) {
      const l = left[i];
      const r = right[i];
      const loud = Math.max(Math.abs(l), Math.abs(r));
      env = glide ? loud + (env - loud) * (loud > env ? attack : release) : Math.max(loud, env * 0.9995);
      let target = 0;
      if (gate) target = env < edge ? -80 : soft > 0 && env < full ? (db(env) - clear) * soft : 0;
      else if (env > edge) {
        const over = db(env) - threshold;
        target = over > half ? over * slope : (slope * (over + half) ** 2) / (2 * Math.max(0.01, knee));
      }
      const opening = gate ? target > gain : target < gain;
      gain = glide ? target : target + (gain - target) * (opening ? attack : release);
      if (gain > -1e-6 && gain < 1e-6) gain = 0;
      const g = 1 - mix + (gain === 0 ? makeup : Math.exp(gain * toLog) * makeup) * mix;
      a[i] = l * g;
      if (b) b[i] = r * g;
    }
    this.env = env;
    this.gain = gain;
    return !this.gone;
  }
}

class Limiter extends Part {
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
      return !this.gone;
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
    return !this.gone;
  }
}

class Crush extends Part {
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
    return !this.gone;
  }
}

class DeEss extends Part {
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
      return !this.gone;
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
    return !this.gone;
  }
}

class Transient extends Part {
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
      return !this.gone;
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
    return !this.gone;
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

class Shift extends Part {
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
    if (this.quiet > 20000) return !this.gone;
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
    return !this.gone;
  }
}

class Capture extends Part {
  process([input]) {
    if (input.length > 0) this.port.postMessage({ frame: currentFrame, channels: input.map((c) => c.slice()) });
    return !this.gone;
  }
}

const block = 32;
const recovery = [0.09, 0.16, 0.42, 0.98].map(Math.log);

class Press extends Part {
  static get parameterDescriptors() {
    return [param("threshold", -24, -100, 0), param("knee", 6, 0, 40), param("ratio", 4, 1, 40), param("attack", 0.01, 0, 1), param("release", 0.2, 0.001, 4), param("mix", 1, 0, 1)];
  }
  constructor() {
    super();
    this.size = Math.round(sampleRate * 0.006);
    this.lines = [new Float32Array(this.size), new Float32Array(this.size)];
    this.at = 0;
    this.seen = 1;
    this.gain = 1;
    this.worst = -1;
    this.goal = 1;
    this.rate = 1;
    this.count = 0;
    this.quiet = 1e9;
    this.look = "";
  }
  bend(x) {
    return x < this.start ? x : this.start + (1 - Math.exp(-this.k * (x - this.start))) / this.k;
  }
  curve(x) {
    return x < this.end ? this.bend(x) : this.endOut * Math.pow(x / this.end, this.slope);
  }
  shape(threshold, knee, ratio) {
    const look = `${threshold}|${knee}|${ratio}`;
    if (look === this.look) return;
    this.look = look;
    this.slope = 1 / ratio;
    this.start = lin(threshold);
    this.end = lin(threshold + knee);
    let low = 0.1;
    let high = 10000;
    for (let i = 0; i < 24; i++) {
      this.k = Math.sqrt(low * high);
      const steep = Math.log(this.bend(this.end * 1.001) / this.bend(this.end)) / Math.log(1.001);
      if (steep < this.slope) high = this.k;
      else low = this.k;
    }
    this.endOut = this.bend(this.end);
    this.makeup = Math.pow(1 / this.curve(1), 0.6);
  }
  plan(attack, release) {
    this.goal = Math.asin(Math.min(1, this.seen)) / (Math.PI / 2);
    const apart = db(this.gain / Math.max(1e-6, this.goal));
    if (this.goal > this.gain) {
      this.worst = -1;
      const x = Math.min(3, 0.25 * (Math.max(-12, Math.min(0, apart)) + 12));
      const i = Math.min(2, Math.floor(x));
      const share = Math.exp(recovery[i] + (recovery[i + 1] - recovery[i]) * (x - i));
      this.rate = lin(5 / (share * release * sampleRate));
    } else {
      this.worst = Math.max(this.worst, apart);
      this.rate = 1 - Math.pow(0.25 / Math.max(0.5, this.worst), 1 / Math.max(1, attack * sampleRate));
    }
  }
  process([input], [output], p) {
    this.shape(p.threshold[0], p.knee[0], p.ratio[0]);
    const [left, right = left] = input;
    const [outL, outR] = output;
    this.quiet = left ? 0 : this.quiet + outL.length;
    if (this.quiet > sampleRate * 3) return !this.gone;
    const mix = p.mix[0];
    const attack = Math.max(0.001, p.attack[0]);
    for (let i = 0; i < outL.length; i++) {
      if (this.count === 0) this.plan(attack, p.release[0]);
      this.count = (this.count + 1) % block;
      const l = left ? left[i] : 0;
      const r = left ? right[i] : 0;
      const loud = Math.max(Math.abs(l), Math.abs(r));
      const cut = loud < 0.0001 ? 1 : this.curve(loud) / loud;
      if (cut > this.seen) this.seen = Math.min(1, this.seen + (cut - this.seen) * (lin(Math.max(2, -db(cut)) / (0.0025 * sampleRate)) - 1));
      else this.seen = cut;
      if (this.rate < 1) this.gain += (this.goal - this.gain) * this.rate;
      else this.gain = Math.min(1, this.gain * this.rate);
      const g = 1 - mix + mix * this.makeup * Math.sin((Math.PI / 2) * this.gain);
      outL[i] = this.lines[0][this.at] * g;
      if (outR) outR[i] = this.lines[1][this.at] * g;
      this.lines[0][this.at] = l;
      this.lines[1][this.at] = r;
      this.at = this.at + 1 === this.size ? 0 : this.at + 1;
    }
    return !this.gone;
  }
}

registerProcessor("runo-press", Press);
registerProcessor("runo-dynamics", Dynamics);
registerProcessor("runo-limiter", Limiter);
registerProcessor("runo-crush", Crush);
registerProcessor("runo-deess", DeEss);
registerProcessor("runo-transient", Transient);
registerProcessor("runo-shift", Shift);
registerProcessor("runo-capture", Capture);
