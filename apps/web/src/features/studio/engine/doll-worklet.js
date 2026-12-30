const { block } = globalThis.RunoParts;
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });
const middles = [0, 45, 52, 57, 62];
const memory = Math.round((2 * sampleRate) / block);
const taped = 1 << 16;
const pause = 0.05 * sampleRate;
const pace = (seconds) => 1 - Math.exp(-1 / (seconds * sampleRate));
const pole = (hertz) => 1 - Math.exp((-2 * Math.PI * Math.min(hertz, sampleRate * 0.45)) / sampleRate);
const ease = (x) => x * x * (3 - 2 * x);

function luck(spot, salt) {
  let h = Math.imul(spot + 9973, 668265263) ^ Math.imul(salt + 17, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

class Doll extends globalThis.RunoLab {
  static get parameterDescriptors() {
    return [
      { name: "zero", defaultValue: 0, automationRate: "k-rate" },
      param("spb", 0.5, 0.05, 6),
      param("mode", 0, 0, 1),
      param("yours", 0, 0, 4),
      param("home", 64, 36, 84),
      param("mood", 0.35, 0, 1),
      param("flat", 1, 0, 1),
      param("shift", 0, -24, 24),
      param("slide", 3, 0, 12),
      param("rise", 0.07, 0.01, 0.4),
      param("young", 1, 0, 1),
      param("formant", 0, -12, 12),
      param("twin", 0, 0, 1),
      param("double", 0, 0, 1),
      param("cut", 0.6, 0, 1),
      param("stutter", 0.3, 0, 1),
      param("repeats", 3, 1, 8),
      param("slice", 0.04, 0.01, 0.15),
      param("every", 0.075, 0.03, 0.3),
      param("metal", 0.1, 0, 1),
      param("digital", 0.1, 0, 1),
      param("low", 150, 20, 1000),
      param("tone", 9000, 800, 20000),
      param("level", 1, 0, 8),
      param("dry", 0, 0, 1),
      param("wet", 1, 0, 1),
      param("scale", 4095, 0, 4095),
    ];
  }
  constructor() {
    super(4);
    this.glide = 1;
    this.middle = 57;
    this.heard = 0;
    this.silent = pause * 2;
    this.held = 0;
    this.step = 0;
    this.goal = 64;
    this.door = { open: false, age: 0, gate: 0, loud: 0, top: 0 };
    this.speeds = { hear: pace(0.001), fall: 1 - pace(0.012), fade: 1 - pace(0.45), open: pace(0.002), shut: pace(0.005) };
    this.echo = null;
    this.outs = [new Float32Array(taped), new Float32Array(taped)];
    this.rings = [new Float32Array(1024), new Float32Array(1024)];
    this.spot = 0;
    this.shapes = [new Float64Array(6), new Float64Array(6)];
    this.crushed = [0, 0];
    this.wait = 0;
  }
  steer(time) {
    super.steer(time);
    if (this.target === null) this.silent += block;
  }
  wish(v, note) {
    if (v === 0) this.think(note);
    return this.goal - note + (v === 1 ? -12 : v === 2 ? 0.14 : v === 3 ? -0.14 : 0) + (v > 1 ? this.lucks[v] * 0.08 : 0);
  }
  think(note) {
    const { now } = this;
    const fresh = this.silent > pause;
    this.silent = 0;
    this.held = fresh ? 0 : this.held + block;
    this.heard = Math.min(memory, this.heard + 1);
    this.middle += (note - this.middle) / this.heard;
    const middle = now.yours ? middles[now.yours] : this.middle;
    this.center = middle;
    let line = note + now.shift;
    let still = this.target + now.shift;
    if (now.mode === 0) {
      const lean = (note - middle) * now.mood;
      if (fresh || Math.abs(lean - this.step) > 0.8) this.step = Math.round(lean);
      line = now.home + lean;
      still = now.home + this.step;
    }
    const flat = line + (still - line) * now.flat;
    this.base = fresh ? flat : this.base + (flat - this.base) * 0.06;
    const steady = now.flat > 0.99 ? this.base : flat + (this.base - flat) * now.flat;
    const climbed = Math.min(1, this.held / (now.rise * sampleRate));
    this.goal = steady - now.slide * (1 - ease(climbed));
  }
  ended(p, beat) {
    const spot = Math.round(beat * 2);
    if (this.door.age < 0.09 * sampleRate || luck(spot, 1) >= p.stutter[0]) return;
    const size = Math.round(p.slice[0] * sampleRate);
    const every = Math.max(size + 96, Math.round(p.every[0] * (0.8 + luck(spot, 2) * 0.4) * sampleRate));
    const count = Math.max(1, Math.round(p.repeats[0] * (0.7 + luck(spot, 3) * 0.6)));
    this.echo = { from: this.spot - size - Math.round(0.03 * sampleRate), size, every, count, age: -Math.round((0.03 + luck(spot, 4) * 0.06) * sampleRate), level: 1 };
  }
  repeat(c) {
    const { echo } = this;
    if (!echo || echo.age < 0) return 0;
    const spot = echo.age % echo.every;
    if (spot >= echo.size) return 0;
    const edge = Math.min(1, spot / 48, (echo.size - spot) / 48);
    return this.outs[c][(echo.from + spot) & (taped - 1)] * edge * echo.level;
  }
  watch(at, p, beat) {
    const { door, speeds } = this;
    const size = Math.abs(this.mono.at(at));
    door.loud = size > door.loud ? door.loud + (size - door.loud) * speeds.hear : door.loud * speeds.fall;
    door.top = Math.max(door.loud, door.top * speeds.fade);
    const line = Math.max(0.0025, door.top * (0.03 + 0.17 * p.cut[0]));
    if (!door.open && door.loud > line * 1.25) {
      door.open = true;
      door.age = 0;
    } else if (door.open && door.loud < line) {
      door.open = false;
      this.ended(p, beat);
    }
    if (door.open) door.age++;
    const floor = Math.max(0, 1 - p.cut[0] * 4);
    door.gate += ((door.open ? 1 : floor) - door.gate) * (door.open ? speeds.open : speeds.shut);
    const { echo } = this;
    if (!echo) return;
    echo.age++;
    if (door.open) echo.level = Math.max(0, echo.level - 1 / 240);
    if (echo.level === 0 || echo.age >= echo.every * echo.count) this.echo = null;
  }
  shapeUp(x, c, p, k) {
    const f = this.shapes[c];
    f[0] += (x - f[0]) * k.low;
    let y = x - f[0];
    f[1] += (y - f[1]) * k.low;
    y -= f[1];
    const ring = this.rings[c];
    const back = ring[(this.spot - k.size - c * 7) & 1023];
    f[2] += (back - f[2]) * 0.6;
    ring[this.spot & 1023] = y + f[2] * 0.72;
    y += f[2] * k.metal;
    if (k.digital > 0) {
      if (this.wait === 0) this.crushed[c] = Math.round(y * k.bits) / k.bits;
      y += (this.crushed[c] - y) * k.digital;
    }
    f[3] += (y - f[3]) * k.tone;
    f[4] += (f[3] - f[4]) * k.tone;
    return f[4];
  }
  process(inputs, outputs, p) {
    this.scale(p.scale[0]);
    this.now = { mode: Math.round(p.mode[0]), yours: Math.round(p.yours[0]), home: p.home[0], mood: p.mood[0], flat: p.flat[0], shift: p.shift[0], slide: p.slide[0], rise: p.rise[0] };
    const wanted = this.now.mode === 0 ? p.home[0] : (this.center ?? 57) + p.shift[0];
    const size = Math.max(0, Math.min(6, 1 + (wanted - (this.center ?? 57)) * 0.22)) * p.young[0] + p.formant[0];
    const share = 1 / (1 + 0.45 * p.twin[0] + 0.3 * p.double[0]);
    this.place(0, { gain: share, formant: size });
    this.place(1, { gain: p.twin[0] * 1.1 * share, formant: size - 3 });
    this.place(2, { gain: p.double[0] * 0.6 * share, formant: size + 0.5, pan: -0.9, late: 0.013 });
    this.place(3, { gain: p.double[0] * 0.6 * share, formant: size - 0.5, pan: 0.9, late: 0.021 });
    const alive = super.process(inputs, outputs);
    if (!alive) return false;
    const [output] = outputs;
    const frames = output[0].length;
    const digital = p.digital[0];
    const k = { low: pole(p.low[0] * 0.64), tone: pole(p.tone[0] * 1.4), metal: p.metal[0] * 0.9, size: Math.round(0.0043 * sampleRate), digital: Math.min(1, digital * 1.5), bits: 160 - 130 * digital };
    const hold = 2 + Math.round(digital * 8);
    const [level, wet, dry] = [p.level[0], p.wet[0], p.dry[0]];
    const start = this.mono.now - frames - this.delay + Math.round(0.002 * sampleRate);
    for (let i = 0; i < frames; i++) {
      this.watch(start + i, p, (currentTime + i / sampleRate - p.zero[0]) / p.spb[0]);
      this.wait = (this.wait + 1) % hold;
      for (let c = 0; c < output.length; c++) {
        const y = this.shapeUp(output[c][i], c, p, k);
        this.outs[c][this.spot & (taped - 1)] = y;
        output[c][i] = (y * this.door.gate + this.repeat(c)) * level * wet;
      }
      this.spot++;
    }
    if (dry > 0 || wet < 1) this.original(output, Math.max(dry, 1 - wet));
    return true;
  }
}

registerProcessor("runo-doll", Doll);
