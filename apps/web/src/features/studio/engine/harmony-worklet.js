const { block, slots } = globalThis.RunoParts;
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });
const wrap = (n) => ((n % 12) + 12) % 12;
const steps = [0, -7, -5, -4, -3, -2, 0, 2, 3, 4, 5, 7, 9];
const plain = [0, -12, -9, -7, -5, -4, 0, 4, 5, 7, 9, 12, 16];
const sides = [-1, 1, -0.55, 0.55];
const lateness = [0.4, 0.75, 1, 0.55];
const glide = 1 - Math.exp(-block / (0.012 * sampleRate));
const silentVoice = () => ({ gain: 0, formant: 0, pan: 0 });
const semis = (n) => Math.pow(2, n / 12);

class Lab extends globalThis.RunoTune {
  constructor(voices) {
    super({ processorOptions: { algorithm: "natural", root: 0, notes: new Array(12).fill(true), knobs: { amount: 1, harmony: 1 }, voices: Array.from({ length: voices }, silentVoice) } });
    this.moves = new Float64Array(voices);
    this.lucks = new Float64Array(voices);
    this.goals = new Float64Array(voices);
    this.luckAt = 0;
    this.mask = -1;
    this.count = 12;
    this.glide = glide;
  }
  scale(mask) {
    if (mask === this.mask) return;
    this.mask = mask;
    this.allowed = Array.from({ length: 12 }, (_, n) => mask === 0 || ((mask >> n) & 1) === 1);
    this.count = this.allowed.filter(Boolean).length;
    this.open = this.count === 12;
  }
  snapped(note) {
    let best = null;
    for (let n = Math.floor(note) - 4; n <= note + 5; n++) if (this.allowed[wrap(n)] && (best === null || Math.abs(n - note) < Math.abs(best - note))) best = n;
    return best ?? Math.round(note);
  }
  roll() {
    if (++this.luckAt % 24 === 0) {
      for (let v = 0; v < this.goals.length; v++) {
        this.seed = (this.seed * 16807) % 2147483647;
        this.goals[v] = (this.seed / 2147483647) * 2 - 1;
      }
    }
    for (let v = 0; v < this.goals.length; v++) this.lucks[v] += (this.goals[v] - this.lucks[v]) * 0.03;
  }
  steer(time) {
    const at = Math.floor(time / block) & (slots - 1);
    const note = this.tracker.note(time);
    this.roll();
    this.voiced[at] = note === null ? 0 : 1;
    if (note === null) {
      this.target = null;
      this.periods[at] = 0;
      for (const ratios of this.ratios) ratios[at] = 1;
      return;
    }
    this.periods[at] = sampleRate / (440 * semis(note - 69));
    const onset = this.target === null;
    this.target = this.choose(note);
    for (let v = 0; v < this.voices.length; v++) {
      const move = this.wish(v, note);
      this.moves[v] = onset ? move : this.moves[v] + (move - this.moves[v]) * this.glide;
      this.ratios[v][at] = semis(Math.max(-30, Math.min(30, this.moves[v])));
    }
  }
  place(v, { gain, formant, pan = 0, late = 0 }) {
    const voice = this.voices[v];
    voice.spec.gain = gain;
    voice.spec.pan = pan;
    voice.formant += (semis(formant) - voice.formant) * 0.2;
    voice.wait = Math.min(4095, Math.round(late * sampleRate));
  }
  original(output, gain) {
    const last = output.length - 1;
    const frames = output[0].length;
    const from = this.mono.now - frames - this.delay;
    for (let i = 0; i < frames; i++) {
      if (last === 0) output[0][i] += this.mono.at(from + i) * gain;
      else for (let c = 0; c < 2; c++) output[c][i] += this.tapes[c].at(from + i) * gain;
    }
  }
}

class Harmony extends Lab {
  static get parameterDescriptors() {
    return [
      ...[1, 2, 3, 4].flatMap((n) => [param(`v${n}`, 0, 0, 12), param(`g${n}`, 0, 0, 1.5)]),
      param("formant", 0, -12, 12),
      param("tight", 0.5, 0, 1),
      param("human", 0.2, 0, 1),
      param("late", 0.015, 0, 0.06),
      param("spread", 0.7, 0, 1),
      param("dry", 1, 0, 1.5),
      param("scale", 4095, 0, 4095),
    ];
  }
  constructor() {
    super(5);
    this.picks = [0, 0, 0, 0];
  }
  wish(v, note) {
    if (v === 0) return 0;
    const pick = this.picks[v - 1];
    if (pick === 0) return 0;
    const { target } = this;
    const away = plain[pick];
    const far = away % 12 === 0 ? away : this.count === 7 ? this.climb(target, steps[pick]) - target : this.snapped(target + away) - target;
    return far - (note - target) * this.tight + this.lucks[v] * this.human * 0.55;
  }
  process(inputs, outputs, p) {
    this.scale(p.scale[0]);
    this.tight = p.tight[0];
    this.human = p.human[0];
    for (let i = 0; i < 4; i++) {
      this.picks[i] = Math.round(p[`v${i + 1}`][0]);
      const gain = this.picks[i] === 0 ? 0 : p[`g${i + 1}`][0];
      this.place(i + 1, { gain, formant: p.formant[0], pan: sides[i] * p.spread[0], late: p.late[0] * lateness[i] });
    }
    const alive = super.process(inputs, outputs);
    if (alive) this.original(outputs[0], p.dry[0]);
    return alive;
  }
}

class Hyper extends Lab {
  static get parameterDescriptors() {
    return [param("pitch", 0, -24, 24), param("formant", 0, -12, 12), param("snap", 0, 0, 1), param("double", 0, 0, 1), param("octave", 0, 0, 1), param("shine", 0, 0, 1), param("crunch", 0, 0, 1), param("mix", 1, 0, 1), param("scale", 4095, 0, 4095)];
  }
  constructor() {
    super(4);
    this.edge = new Float64Array(4);
  }
  wish(v, note) {
    const near = (this.target - note) * this.snap;
    return this.pitch + near + (v === 1 ? 0.13 : v === 2 ? -0.13 : v === 3 ? 12 : 0) + (v === 1 || v === 2 ? this.lucks[v] * 0.12 : 0);
  }
  process(inputs, outputs, p) {
    this.scale(p.scale[0]);
    this.pitch = p.pitch[0];
    this.snap = p.snap[0];
    const formant = p.formant[0];
    const double = p.double[0];
    const mix = p.mix[0];
    this.place(0, { gain: 1 - 0.25 * double, formant });
    this.place(1, { gain: double * 0.55, formant: formant + 0.6, pan: -0.9, late: 0.011 });
    this.place(2, { gain: double * 0.55, formant: formant - 0.6, pan: 0.9, late: 0.019 });
    this.place(3, { gain: p.octave[0] * 0.5, formant: formant + 1.5 });
    const alive = super.process(inputs, outputs);
    if (!alive) return false;
    const [output] = outputs;
    const shine = p.shine[0];
    const push = 1 + p.crunch[0] * p.crunch[0] * 24;
    const calm = 1 / Math.pow(push, 0.72);
    const pole = 1 - Math.exp((-2 * Math.PI * 3800) / sampleRate);
    for (let c = 0; c < output.length; c++) {
      const out = output[c];
      for (let i = 0; i < out.length; i++) {
        let x = out[i];
        this.edge[c] += pole * (x - this.edge[c]);
        const high = x - this.edge[c];
        x += (high * 1.1 + Math.tanh(high * 7) * 0.12) * shine;
        if (push > 1) x = Math.tanh(x * push) * calm;
        out[i] = x * mix;
      }
    }
    if (mix < 1) this.original(output, 1 - mix);
    return true;
  }
}

globalThis.RunoLab = Lab;
registerProcessor("runo-harmony", Harmony);
registerProcessor("runo-hyper", Hyper);
