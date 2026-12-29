const hop = 256;
const slim = 4;
const span = 400;
const block = 16;
const slots = 512;
const ranges = { any: [70, 1050], soprano: [160, 1400], alto: [90, 900], low: [55, 500], instrument: [70, 1600], bass: [30, 400] };
const hann = Float32Array.from({ length: 1026 }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * Math.min(i, 1024)) / 1024));
const bell = (x) => {
  const at = x * 1024;
  const i = at | 0;
  return hann[i] + (hann[i + 1] - hann[i]) * (at - i);
};

class Tape {
  constructor(size) {
    this.data = new Float32Array(size);
    this.mask = size - 1;
    this.now = 0;
  }
  push(x) {
    this.data[this.now & this.mask] = x;
    this.now++;
  }
  at(i) {
    return this.data[i & this.mask];
  }
  read(pos) {
    const i = Math.floor(pos);
    const f = pos - i;
    const { data, mask } = this;
    const a = data[(i - 1) & mask];
    const b = data[i & mask];
    const c = data[(i + 1) & mask];
    const d = data[(i + 2) & mask];
    const k = 0.5 * (c - a);
    const m = a - 2.5 * b + 2 * c - 0.5 * d;
    const n = 0.5 * (d - a) + 1.5 * (b - c);
    return ((n * f + m) * f + k) * f + b;
  }
}

class Tracker {
  constructor(tape, depth, range = "any") {
    const [lowest, highest] = ranges[range];
    this.doubt = 0.32;
    this.tape = tape;
    this.depth = depth;
    this.small = new Tape(2048);
    this.rate = sampleRate / slim;
    this.longest = Math.floor(this.rate / lowest);
    this.shortest = Math.floor(this.rate / highest);
    this.middle = (span + this.longest) / 2;
    this.base = slim * (hop / slim - 1 - this.middle) - 0.5;
    this.dips = new Float32Array(this.longest + 2);
    this.view = new Float32Array(span + this.longest + 8);
    this.path = [];
    this.frames = new Array(128).fill(null);
    this.count = 0;
    this.sums = [0, 0];
  }
  push(x) {
    this.sums[0] += x;
    if (this.tape.now % slim !== 0) return;
    this.small.push((this.sums[0] + this.sums[1]) / (slim * 2));
    this.sums[1] = this.sums[0];
    this.sums[0] = 0;
    if (this.small.now % (hop / slim) === 0) this.listen();
  }
  listen() {
    const { small, dips, shortest, longest } = this;
    const { data, mask } = small;
    const center = small.now - 1 - this.middle;
    let energy = 0;
    for (let k = 0, a = Math.floor(center - span / 2); k < span; k++) energy += data[(a + k) & mask] ** 2;
    const states = [{ lag: 0, cost: this.doubt }];
    if (energy / span > 1e-7) {
      let running = 0;
      const { view } = this;
      const start = small.now - view.length;
      for (let k = 0; k < view.length; k++) view[k] = data[(start + k) & mask];
      for (let lag = 1; lag <= longest + 1; lag++) {
        const a = Math.max(0, Math.floor(center - (lag + span) / 2) - start);
        let sum = 0;
        for (let k = a, e = a + span, j = a + lag; k < e; k++, j++) {
          const d = view[k] - view[j];
          sum += d * d;
        }
        running += sum;
        dips[lag] = (sum * lag) / Math.max(1e-12, running);
      }
      for (let lag = shortest; lag <= longest; lag++) {
        const b = dips[lag];
        const a = dips[lag - 1];
        const c = dips[lag + 1];
        if (b > 0.55 || b > a || b >= c) continue;
        const bend = a + c - 2 * b;
        const fine = bend > 0 ? lag + (a - c) / (2 * bend) : lag;
        states.push({ lag: fine, cost: b + 0.035 * Math.log2(lag / shortest) });
      }
      if (states.length > 6) states.splice(0, states.length, states[0], ...states.slice(1).sort((x, y) => x.cost - y.cost).slice(0, 5));
    }
    const before = this.path[this.path.length - 1];
    let least = Infinity;
    for (const s of states) {
      s.total = s.cost;
      s.back = 0;
      if (before) {
        let best = Infinity;
        before.forEach((p, i) => {
          const move = p.lag && s.lag ? Math.abs(Math.log2(p.lag / s.lag)) * 1.1 : p.lag || s.lag ? 0.14 : 0;
          if (p.total + move < best) {
            best = p.total + move;
            s.back = i;
          }
        });
        s.total += best;
      }
      least = Math.min(least, s.total);
    }
    for (const s of states) s.total -= least;
    this.path.push(states);
    if (this.path.length <= this.depth) return;
    let pick = states.findIndex((s) => s.total === 0);
    for (let i = this.path.length - 1; i > 0; i--) pick = this.path[i][pick].back;
    const { lag } = this.path.shift()[pick];
    const time = this.count * hop + this.base;
    const period = lag ? this.refine(lag * slim, time) : 0;
    this.frames[this.count & 127] = period ? { period, note: 69 + 12 * Math.log2(sampleRate / period / 440) } : null;
    this.count++;
  }
  refine(guess, time) {
    const times = Math.max(1, Math.min(4, Math.floor(700 / guess)));
    const middle = Math.round(guess * times);
    const reach = 2 + times;
    const values = [];
    let best = 0;
    for (let i = 0; i <= reach * 2; i++) {
      const lag = middle - reach + i;
      const a = Math.floor(time - (lag + 1024) / 2);
      let sum = 0;
      for (let k = a; k < a + 1024; k += 2) {
        const d = this.tape.at(k) - this.tape.at(k + lag);
        sum += d * d;
      }
      values.push(sum);
      if (sum < values[best]) best = i;
    }
    const lag = middle - reach + best;
    if (best === 0 || best === reach * 2) return guess;
    const [a, b, c] = [values[best - 1], values[best], values[best + 1]];
    const bend = a + c - 2 * b;
    return (bend > 0 ? lag + (a - c) / (2 * bend) : lag) / times;
  }
  note(time) {
    const x = Math.max(this.count - 126, Math.min(this.count - 1, (time - this.base) / hop));
    if (x < 0) return null;
    const i = Math.floor(x);
    const a = this.frames[i & 127];
    const b = i + 1 < this.count ? this.frames[(i + 1) & 127] : a;
    if (a && b && Math.abs(a.note - b.note) < 3) return a.note + (b.note - a.note) * (x - i);
    return (x - i < 0.5 ? a : b)?.note ?? null;
  }
}

class Splice {
  constructor(delay) {
    this.home = delay;
    this.d = delay;
    this.old = 0;
    this.fade = 0;
    this.length = 1;
  }
  step(ratio, period) {
    this.d += 1 - ratio;
    this.old += 1 - ratio;
    if (this.fade > 0) {
      this.fade--;
      return;
    }
    const drift = Math.max(0.02, Math.abs(1 - ratio));
    const low = this.home > 0 ? this.home - period / 2 : ratio > 1 ? 4 + period * 0.3 : 3;
    const move = this.d < low ? period : this.d > low + period + 1 ? -period : 0;
    if (!move) return;
    this.old = this.d;
    this.d += move;
    if (this.d < 3) this.d += Math.ceil((3 - this.d) / period) * period;
    this.length = Math.max(12, Math.min(period, ((this.home > 0 ? 0.7 : 0.3) * period) / drift, sampleRate * 0.012));
    this.fade = Math.floor(this.length);
  }
  read(tape) {
    const now = tape.now - 1;
    const fresh = tape.read(now - Math.max(2, this.d));
    if (this.fade <= 0) return fresh;
    const w = bell(Math.min(1, this.fade / this.length));
    return fresh * (1 - w) + tape.read(now - Math.max(2, this.old)) * w;
  }
}

class Grains {
  constructor() {
    this.next = 0;
    this.live = [];
  }
  step(tune, out, v) {
    const { formant } = tune.voices[v];
    const period = tune.periods[Math.floor(out / block) & (slots - 1)] || 240;
    if (this.next < out - 1) this.next = out + 1;
    while (out + Math.min(tune.ahead - block, period / formant) >= this.next) {
      const mark = tune.nearest(this.next);
      if (!mark) return;
      const ratio = tune.ratios[v][Math.floor(this.next / block) & (slots - 1)] || 1;
      this.live.push({ from: mark.at, to: this.next, left: mark.left, right: mark.right, gain: Math.sqrt(formant / ratio) });
      this.next += mark.right / ratio;
    }
  }
  read(tape, out, formant) {
    let y = 0;
    for (const g of this.live) {
      const u = (out - g.to) * formant;
      if (u <= -g.left || u >= g.right) continue;
      y += g.gain * bell(u < 0 ? 1 + u / g.left : 1 - u / g.right) * tape.read(g.from + u);
    }
    return y;
  }
  sweep(out, formant) {
    const first = this.live[0];
    if (first && (out - first.to) * formant >= first.right) this.live.shift();
  }
}

globalThis.RunoParts = { Tape, Tracker, Splice, Grains, block, slots };
