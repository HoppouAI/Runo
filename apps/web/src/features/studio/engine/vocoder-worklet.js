const { Tape, Tracker } = globalThis.RunoParts;
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });
const keys = 8;
const most = 40;
const crowd = 7;
const semis = (n) => Math.pow(2, n / 12);
const hertz = (note) => 440 * semis(note - 69);
const pace = (seconds) => 1 - Math.exp(-1 / (Math.max(0.0002, seconds) * sampleRate));
const wrap = (n) => ((n % 12) + 12) % 12;

const fold = (phase, step) => {
  if (phase < step) {
    const t = phase / step;
    return t + t - t * t - 1;
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
};

function wave(kind, phase, step, width) {
  if (kind === 0) return 2 * phase - 1 - fold(phase, step);
  if (kind === 1 || kind === 2) {
    const turn = kind === 1 ? 0.5 : width;
    const later = phase + 1 - turn;
    return (phase < turn ? 1 : -1) + fold(phase, step) - fold(later >= 1 ? later - 1 : later, step) - (2 * turn - 1);
  }
  if (kind === 3) return 1 - 4 * Math.abs(phase - 0.5);
  return Math.sin(2 * Math.PI * phase);
}

class Tones {
  constructor(count, voices) {
    this.phases = Float64Array.from({ length: count * voices }, (_, i) => ((i % voices) * 0.13 + Math.floor(i / voices) * 0.37) % 1);
    this.voices = voices;
  }
  run(slot, note, { kind, detune, unison, width }, out) {
    const middle = (unison - 1) / 2;
    let left = 0;
    let right = 0;
    for (let u = 0; u < unison; u++) {
      const at = slot * this.voices + u;
      const lean = middle ? (u - middle) / middle : 0;
      const step = Math.min(0.45, hertz(note + lean * detune) / sampleRate);
      let phase = this.phases[at] + step;
      if (phase >= 1) phase -= 1;
      this.phases[at] = phase;
      const x = wave(kind, phase, step, 0.22);
      left += x * (1 - lean * width);
      right += x * (1 + lean * width);
    }
    const level = 1 / Math.sqrt(unison);
    out[0] += left * level;
    out[1] += right * level;
  }
}

class Sung extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gone = false;
    this.port.onmessage = () => {
      this.gone = true;
    };
    this.tape = new Tape(16384);
    this.tracker = new Tracker(this.tape, 2);
    this.heard = null;
    this.seed = 4242;
    this.pair = [0, 0];
  }
  random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed / 2147483647) * 2 - 1;
  }
  listen(x) {
    this.tape.push(x);
    this.tracker.push(x);
    if (this.tape.now % 64 === 0) this.heard = this.tracker.note(this.tape.now - this.late);
  }
}

class Band {
  constructor() {
    this.s = new Float64Array(16);
    this.c = new Float64Array(6);
    this.level = 0;
  }
  tune(at, frequency, q) {
    const w = (2 * Math.PI * Math.min(frequency, sampleRate * 0.46)) / sampleRate;
    const alpha = Math.sin(w) / (2 * q);
    const scale = 1 + alpha;
    this.c[at] = alpha / scale;
    this.c[at + 1] = (-2 * Math.cos(w)) / scale;
    this.c[at + 2] = (1 - alpha) / scale;
  }
  run(x, at, spot) {
    const { s, c } = this;
    const b = c[at];
    const a1 = c[at + 1];
    const a2 = c[at + 2];
    const y = b * x + s[spot];
    s[spot] = s[spot + 1] - a1 * y;
    s[spot + 1] = -b * x - a2 * y;
    const z = b * y + s[spot + 2];
    s[spot + 2] = s[spot + 3] - a1 * z;
    s[spot + 3] = -b * y - a2 * z;
    return z;
  }
}

const evens = [0.8, 0.44, 0.6, 0.68, 0.56, 1.3];
const chords = [[0], [0, 7], [0, 4, 7], [0, 3, 7], [0, 5, 7], [0, 4, 7, 11], [0, 3, 7, 10], [0, 12]];

class Vocoder extends Sung {
  static get parameterDescriptors() {
    return [
      ...Array.from({ length: keys }, (_, i) => param(`n${i + 1}`, -1, -2, 127)),
      param("notes", 0, 0, 2),
      param("chord", 0, 0, 7),
      param("root", 0, 0, 11),
      param("octave", 0, -3, 3),
      param("wave", 0, 0, 5),
      param("bands", 24, 4, most),
      param("focus", 1, 0.3, 3),
      param("low", 90, 40, 1000),
      param("high", 11000, 2000, 16000),
      param("shift", 0, -12, 12),
      param("attack", 0.004, 0.0005, 0.2),
      param("release", 0.04, 0.002, 1),
      param("detune", 0.1, 0, 1),
      param("glide", 0.02, 0, 0.5),
      param("breath", 0.1, 0, 1),
      param("sharp", 0.4, 0, 1),
      param("spread", 0.4, 0, 1),
      param("level", 1, 0, 8),
      param("wet", 1, 0, 1),
      param("dry", 0, 0, 1),
    ];
  }
  constructor() {
    super();
    this.late = Math.round(0.052 * sampleRate);
    this.bands = Array.from({ length: most }, () => new Band());
    this.tones = new Tones(keys, 3);
    this.want = new Float64Array(keys);
    this.pitch = new Float64Array(keys);
    this.gate = new Float64Array(keys);
    this.look = "";
    this.last = 48;
    this.edge = 0;
    this.hiss = 0;
    this.hissed = 0;
    this.quiet = 0;
  }
  shape(count, low, high, focus, shift) {
    const look = `${count}|${low}|${high}|${focus}|${shift}`;
    if (look === this.look) return;
    this.look = look;
    const ratio = Math.pow(high / low, 1 / Math.max(1, count - 1));
    const q = Math.max(0.6, (Math.sqrt(ratio) / (ratio - 1)) * focus * 0.85);
    for (let i = 0; i < count; i++) {
      const at = low * Math.pow(ratio, i);
      this.bands[i].tune(0, at, q);
      this.bands[i].tune(3, at * semis(shift), q);
    }
  }
  choose(p) {
    const mode = p.notes[0] > 1.5 && p.n1[0] < -1.5 ? 1 : Math.round(p.notes[0]);
    const up = 12 * Math.round(p.octave[0]);
    if (mode === 2 && p.n1[0] > -0.5) {
      for (let i = 0; i < keys; i++) {
        const note = Math.round(p[`n${i + 1}`][0]);
        this.want[i] = note > 0 ? note + up : 0;
      }
      return;
    }
    if (this.heard !== null) this.last = this.heard;
    const base = (mode !== 1 ? this.last : 48 + Math.round(p.root[0])) + up;
    const chord = chords[Math.round(p.chord[0])] ?? chords[0];
    for (let i = 0; i < keys; i++) this.want[i] = i < chord.length ? base + chord[i] : 0;
  }
  process([input], [output], p) {
    const [left, right = left] = input;
    const [outL, outR] = output;
    const frames = outL.length;
    this.quiet = left ? 0 : this.quiet + frames;
    if (this.quiet > sampleRate * 2) return !this.gone;
    const count = Math.round(p.bands[0]);
    this.shape(count, p.low[0], p.high[0], p.focus[0], p.shift[0]);
    this.choose(p);
    const kind = Math.round(p.wave[0]);
    const look = { kind: Math.min(4, kind), detune: p.detune[0] * 0.35, unison: p.detune[0] > 0.001 ? 3 : 1, width: 0 };
    const [rise, fall] = [pace(p.attack[0]), pace(p.release[0])];
    const slide = pace(p.glide[0] / 3);
    const touch = pace(0.006);
    const breath = kind === 5 ? 1 : p.breath[0] * 0.5;
    const spread = p.spread[0];
    const sharp = p.sharp[0] * 0.9;
    const gain = p.level[0] * (9 + count * 0.22) * Math.pow(p.focus[0], 0.4) * evens[kind];
    const [wet, dry] = [p.wet[0], p.dry[0]];
    const top = 1 - Math.exp((-2 * Math.PI * 5200) / sampleRate);
    const { pair } = this;
    for (let k = 0; k < frames; k++) {
      const l = left ? left[k] : 0;
      const r = left ? right[k] : 0;
      const x = (l + r) * 0.5;
      this.listen(x);
      pair[0] = 0;
      pair[1] = 0;
      let playing = 0;
      for (let i = 0; i < keys; i++) {
        const want = this.want[i];
        this.gate[i] += ((want > 0 ? 1 : 0) - this.gate[i]) * touch;
        if (this.gate[i] < 0.0005) {
          if (want > 0 && this.pitch[i] === 0) this.pitch[i] = want;
          else if (want === 0) this.pitch[i] = 0;
          if (want === 0) continue;
        }
        if (want > 0) this.pitch[i] += (want - this.pitch[i]) * slide;
        playing += this.gate[i];
        if (kind === 5) continue;
        const [a, b] = pair;
        pair[0] = 0;
        pair[1] = 0;
        this.tones.run(i, this.pitch[i], look, pair);
        pair[0] = a + pair[0] * this.gate[i];
        pair[1] = b + pair[1] * this.gate[i];
      }
      const noise = this.random();
      const carrier = (pair[0] * 0.5) / Math.sqrt(Math.max(1, playing)) + noise * breath * Math.min(1, playing);
      this.edge += top * (x - this.edge);
      const highs = x - this.edge;
      let a = 0;
      let b = 0;
      for (let i = 0; i < count; i++) {
        const band = this.bands[i];
        const size = Math.abs(band.run(x, 0, 0));
        band.level += (size - band.level) * (size > band.level ? rise : fall);
        const y = band.run(carrier, 3, 4) * band.level;
        const side = i & 1 ? spread : -spread;
        a += y * (1 - side);
        b += y * (1 + side);
      }
      this.hissed += (Math.abs(highs) - this.hissed) * (Math.abs(highs) > this.hissed ? 0.02 : 0.002);
      this.hiss += top * (noise - this.hiss);
      const air = ((noise - this.hiss) * this.hissed * 0.7 + highs * 0.6) * sharp;
      outL[k] = l * dry + (a * gain + air) * wet;
      if (outR) outR[k] = r * dry + (b * gain + air) * wet;
    }
    return !this.gone;
  }
}

class Synthesize extends Sung {
  static get parameterDescriptors() {
    return [
      param("wave", 0, 0, 4),
      param("octave", 0, -3, 3),
      param("snap", 1, 0, 1),
      param("glide", 0.02, 0, 0.5),
      param("unison", 5, 1, crowd),
      param("detune", 0.3, 0, 1),
      param("width", 0.7, 0, 1),
      param("sub", 0.2, 0, 1),
      param("fifth", 0, 0, 1),
      param("noise", 0, 0, 1),
      param("cutoff", 4000, 60, 18000),
      param("bite", 0.2, 0, 1),
      param("open", 0.4, 0, 1),
      param("attack", 0.005, 0.001, 1),
      param("release", 0.12, 0.005, 3),
      param("gate", 0.006, 0, 0.3),
      param("follow", 0.7, 0, 1),
      param("drive", 0, 0, 1),
      param("wet", 1, 0, 1.5),
      param("dry", 0, 0, 1),
      param("scale", 4095, 0, 4095),
    ];
  }
  constructor() {
    super();
    this.late = Math.round(0.052 * sampleRate);
    this.delay = Math.round(0.06 * sampleRate);
    this.back = [new Tape(4096), new Tape(4096)];
    this.lead = new Tones(1, crowd);
    this.under = new Tones(2, 1);
    this.note = 48;
    this.target = 48;
    this.loud = 0;
    this.level = 0;
    this.f = new Float64Array(4);
    this.g = 0.1;
    this.quiet = 0;
  }
  near(note, mask, snap) {
    if (snap <= 0) return note;
    const allowed = (n) => mask === 0 || ((mask >> wrap(n)) & 1) === 1;
    let best = null;
    for (let n = Math.floor(note) - 6; n <= note + 7; n++) if (allowed(n) && (best === null || Math.abs(n - note) < Math.abs(best - note))) best = n;
    if (this.held !== undefined && allowed(this.held) && Math.abs(this.held - note) < Math.abs(best - note) + 0.35) best = this.held;
    this.held = best;
    return note + (best - note) * snap;
  }
  process([input], [output], p) {
    const [left, right = left] = input;
    const [outL, outR] = output;
    const frames = outL.length;
    this.quiet = left ? 0 : this.quiet + frames;
    if (this.quiet > sampleRate * (p.release[0] * 6 + 1)) return !this.gone;
    const unison = Math.round(p.unison[0]);
    const look = { kind: Math.round(p.wave[0]), detune: unison > 1 ? p.detune[0] * 0.5 : 0, unison, width: p.width[0] };
    const low = { kind: 1, detune: 0, unison: 1, width: 0 };
    const [rise, fall] = [pace(p.attack[0] / 2), pace(p.release[0] / 3)];
    const slide = pace(p.glide[0] / 3);
    const { pair, f } = this;
    const up = 12 * Math.round(p.octave[0]);
    const push = 1 + p.drive[0] * p.drive[0] * 20;
    const calm = 1 / Math.pow(push, 0.3);
    const damp = 2 - 1.88 * p.bite[0];
    const mix = [p.sub[0] * 0.8, p.fifth[0] * 0.5, p.noise[0] * 0.5];
    for (let k = 0; k < frames; k++) {
      const l = left ? left[k] : 0;
      const r = left ? right[k] : 0;
      const x = (l + r) * 0.5;
      this.listen(x);
      this.back[0].push(l);
      this.back[1].push(r);
      const old = this.back[0].now - 1 - this.delay;
      const [a, b] = [this.back[0].at(old), this.back[1].at(old)];
      const size = Math.abs(a + b) * 0.5;
      this.loud += (size - this.loud) * (size > this.loud ? 0.01 : 0.0009);
      const heard = this.heard;
      if (heard !== null && this.tape.now % 64 === 0) this.target = this.near(heard, p.scale[0], p.snap[0]);
      const open = heard !== null && this.loud > p.gate[0];
      if (open && this.level < 0.002) this.note = this.target;
      this.note += (this.target - this.note) * slide;
      const goal = open ? 0.32 * (1 - p.follow[0]) + Math.min(1, this.loud * 1.6) * p.follow[0] : 0;
      this.level += (goal - this.level) * (goal > this.level ? rise : fall);
      if (this.level < 0.00005) {
        outL[k] = a * p.dry[0];
        if (outR) outR[k] = b * p.dry[0];
        continue;
      }
      pair[0] = 0;
      pair[1] = 0;
      this.lead.run(0, this.note + up, look, pair);
      let [y, z] = pair;
      if (mix[0] > 0) {
        pair[0] = 0;
        this.under.run(0, this.note + up - 12, low, pair);
        y += pair[0] * mix[0];
        z += pair[0] * mix[0];
      }
      if (mix[1] > 0) {
        pair[0] = 0;
        this.under.run(1, this.note + up + 7, { ...look, unison: 1, width: 0 }, pair);
        y += pair[0] * mix[1];
        z += pair[0] * mix[1];
      }
      if (mix[2] > 0) {
        const hiss = this.random() * mix[2];
        y += hiss;
        z += hiss;
      }
      if (k % 16 === 0) this.g = Math.tan((Math.PI * Math.min(sampleRate * 0.45, p.cutoff[0] * Math.pow(2, p.open[0] * 5 * Math.min(1, this.level * 2.2)))) / sampleRate);
      const { g } = this;
      const h = 1 / (1 + g * (g + damp));
      for (let c = 0; c < 2; c++) {
        const s = c * 2;
        const high = ((c ? z : y) - (damp + g) * f[s] - f[s + 1]) * h;
        const mid = high * g + f[s];
        f[s] = high * g + mid;
        const soft = mid * g + f[s + 1];
        f[s + 1] = mid * g + soft;
        if (c) z = soft;
        else y = soft;
      }
      const gain = this.level * 0.9;
      y = push > 1 ? Math.tanh(y * gain * push) * calm : y * gain;
      z = push > 1 ? Math.tanh(z * gain * push) * calm : z * gain;
      outL[k] = a * p.dry[0] + y * p.wet[0];
      if (outR) outR[k] = b * p.dry[0] + z * p.wet[0];
    }
    return !this.gone;
  }
}

registerProcessor("runo-vocoder", Vocoder);
registerProcessor("runo-synthesize", Synthesize);
