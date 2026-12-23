const hop = 256;
const slim = 4;
const span = 400;
const block = 16;
const slots = 512;
const lowest = 70;
const highest = 1050;
const keep = (seconds) => (seconds < 0.0005 ? 0 : Math.exp(-block / (seconds * sampleRate)));
const hann = Float32Array.from({ length: 1026 }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * Math.min(i, 1024)) / 1024));
const bell = (x) => {
  const at = x * 1024;
  const i = at | 0;
  return hann[i] + (hann[i + 1] - hann[i]) * (at - i);
};
const climbs = [0, 2, 4, 5, 7, 9, 11, 12];
const falls = [0, -1, -3, -5, -7, -8, -10, -12];
const wrap = (n) => ((n % 12) + 12) % 12;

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
  constructor(tape, depth) {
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
    const states = [{ lag: 0, cost: 0.32 }];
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

class Tune extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.quick = processorOptions.algorithm === "live";
    this.delay = this.quick ? 0 : Math.ceil((0.081 * sampleRate) / block) * block;
    this.ahead = this.quick ? 0 : Math.floor((0.0208 * sampleRate) / block) * block;
    this.tapes = [new Tape(16384), new Tape(16384)];
    this.mono = new Tape(16384);
    this.tracker = new Tracker(this.mono, this.quick ? 1 : 4);
    this.chaser = this.quick ? new globalThis.RunoChaser(this.mono) : null;
    this.fine = 0;
    this.slope = 0;
    this.before = 0;
    this.periods = new Float32Array(slots);
    this.voiced = new Uint8Array(slots);
    this.marks = [{ at: 0, left: 240, right: 240, voiced: false }];
    this.target = null;
    this.error = 0;
    this.still = 0;
    this.filters = [new Float32Array(6), new Float32Array(6)];
    this.apply(processorOptions);
    this.port.onmessage = (e) => (e.data === "stop" ? (this.gone = true) : this.apply(e.data));
  }
  apply({ notes, root, amount, voices, harmony, algorithm, tone }) {
    this.allowed = notes;
    this.open = notes.every((on) => on === notes[0]);
    this.root = root;
    this.hold = keep(0.003 + 0.108 * (1 - amount));
    this.lead = this.quick ? 0 : 0.0085 * sampleRate * Math.min(1, (1 - amount) * 4);
    this.harmony = harmony;
    this.tone = tone ?? {};
    this.colored = !!tone;
    const old = this.voices ?? [];
    this.ratios = voices.map((_, v) => this.ratios?.[v] ?? new Float32Array(slots).fill(1));
    this.voices = voices.map((spec, v) => {
      const natural = !this.quick && (algorithm === "natural" || !!spec.natural || spec.formant !== undefined);
      const same = old[v]?.natural === natural ? old[v] : null;
      return {
        spec,
        natural,
        formant: Math.pow(2, Math.max(-6, Math.min(7, spec.formant ?? 0)) / 12),
        engine: same?.engine ?? (natural ? new Grains() : new Splice(this.delay)),
        interval: same?.interval ?? 0,
        level: same?.level ?? 0,
        late: same?.late ?? [new Float32Array(4096), new Float32Array(4096)],
        wait: Math.min(4095, Math.round(((spec.delay ?? 0) / 1000) * sampleRate)),
      };
    });
  }
  choose(note) {
    let best = null;
    for (let n = Math.floor(note) - 6; n <= Math.floor(note) + 7; n++) {
      if (this.allowed[wrap(n)] && (best === null || Math.abs(n - note) < Math.abs(best - note))) best = n;
    }
    if (best === null) return Math.round(note);
    const { target } = this;
    if (target !== null && this.allowed[wrap(target)] && Math.abs(target - note) < Math.abs(best - note) + 0.44) return target;
    return best;
  }
  climb(from, steps) {
    if (this.open) return from + (steps < 0 ? falls : climbs)[Math.min(7, Math.abs(steps))];
    let n = from;
    let left = Math.abs(steps);
    for (let guard = 0; left > 0 && guard < 48; guard++) {
      n += Math.sign(steps);
      if (this.allowed[wrap(n)]) left--;
    }
    return n;
  }
  hear(time) {
    const note = this.tracker.note(time);
    if (!this.chaser) return note;
    if (time % (block * 4) === 0 || (note === null) !== (this.fine === 0)) this.fine = this.chaser.follow(note === null ? 0 : sampleRate / (440 * Math.pow(2, (note - 69) / 12)));
    return this.fine ? 69 + 12 * Math.log2(sampleRate / this.fine / 440) : null;
  }
  steer(time) {
    const at = Math.floor(time / block) & (slots - 1);
    const note = this.hear(time);
    this.voiced[at] = note === null ? 0 : 1;
    if (note === null) {
      this.target = null;
      this.periods[at] = 0;
      for (const ratios of this.ratios) ratios[at] = 1;
      return;
    }
    this.periods[at] = sampleRate / (440 * Math.pow(2, (note - 69) / 12));
    const onset = this.target === null;
    this.slope = onset ? 0 : this.slope * 0.9 + (note - this.before) * 0.1;
    this.before = note;
    const soon = this.quick ? note + this.slope * 10 : (this.lead && this.tracker.note(time + this.lead)) || note;
    const heard = Math.abs(soon - note) < 1.5 ? soon : note;
    this.target = this.choose(heard);
    const off = heard - this.target;
    this.error = onset ? off * (1 - this.hold) : off + (this.error - off) * this.hold;
    const shift = -this.error;
    const clock = time / sampleRate;
    this.voices.forEach((voice, v) => {
      const { spec } = voice;
      let want = spec.semitones ?? 0;
      if (spec.steps) want += this.climb(this.target, spec.steps) - this.target;
      if (spec.fixed !== undefined) {
        const home = this.root + 12 * Math.round((this.target - this.root) / 12);
        want += this.climb(home, spec.fixed) - note - shift;
      }
      voice.interval = onset || spec.fixed !== undefined ? want : want + (voice.interval - want) * 0.96;
      let semitones = shift + voice.interval;
      if (spec.detune) semitones += (spec.detune / 100) * (1 + 0.5 * Math.sin(clock * 3.1 + v * 2) * Math.sin(clock * 1.3 + v));
      if (spec.wobble) semitones += spec.wobble[1] * Math.sin(2 * Math.PI * spec.wobble[0] * clock);
      this.ratios[v][at] = Math.pow(2, semitones / 12);
    });
  }
  loud(time) {
    let sum = 0;
    for (let k = -12; k <= 12; k += 4) sum += this.mono.at(time + k) ** 2;
    return sum;
  }
  mark(until) {
    for (let last = this.marks[this.marks.length - 1]; last.at < until; last = this.marks[this.marks.length - 1]) {
      const at = Math.floor(last.at / block) & (slots - 1);
      const period = last.at > 0 ? this.periods[at] : 0;
      let right = 240;
      if (period > 0) {
        right = period;
        const reach = period * (last.voiced ? 0.14 : 0.5);
        const middle = Math.round(last.at + period);
        let best = 0;
        let level = this.loud(middle) * 1.05;
        for (let k = 4; k <= reach; k += 4) {
          for (const side of [-k, k]) {
            const e = this.loud(middle + side);
            if (e <= level) continue;
            level = e;
            best = side;
          }
        }
        right += last.voiced ? best * 0.25 : best;
      }
      last.right = right;
      this.marks.push({ at: last.at + right, left: right, right, voiced: period > 0 });
      if (this.marks.length > 64) this.marks.shift();
    }
  }
  nearest(time) {
    const { marks } = this;
    let i = marks.length - 2;
    while (i > 0 && marks[i].at > time) i--;
    if (i < 0) return null;
    const a = marks[i];
    const b = marks[i + 1];
    return i + 2 < marks.length && b.at - time < time - a.at ? b : a;
  }
  color(x, c) {
    const { low, high, drive, hold } = this.tone;
    const f = this.filters[c];
    let y = x;
    if (low) {
      const k = 1 - Math.exp((-2 * Math.PI * low) / sampleRate);
      f[0] += (y - f[0]) * k;
      y -= f[0];
      f[1] += (y - f[1]) * k;
      y -= f[1];
    }
    if (drive) y = Math.tanh(y * drive) / Math.pow(drive, 0.7);
    if (hold) {
      if (f[4] <= 0) {
        f[4] = hold;
        f[5] = Math.round(y * 128) / 128;
      }
      f[4]--;
      y = f[5];
    }
    if (high) {
      const k = 1 - Math.exp((-2 * Math.PI * high) / sampleRate);
      f[2] += (y - f[2]) * k;
      f[3] += (f[2] - f[3]) * k;
      y = f[3];
    }
    return y;
  }
  process([input], [output]) {
    if (this.gone) return false;
    const frames = output[0].length;
    const wide = input.length > 1 && output.length > 1;
    let peak = 0;
    for (const channel of input) for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(channel[i]));
    this.still = peak < 1e-6 ? this.still + frames : 0;
    const idle = this.still > sampleRate * 0.5;
    for (let i = 0; i < frames; i++) {
      const left = input[0]?.[i] ?? 0;
      const right = input[1]?.[i] ?? left;
      this.tapes[0].push(left);
      this.tapes[1].push(right);
      this.mono.push((left + right) / 2);
      this.tracker.push((left + right) / 2);
      const { now } = this.mono;
      if (now % block === 0) {
        const time = now - this.delay + this.ahead;
        if (time >= 0) {
          this.steer(time);
          if (this.voices.some((voice) => voice.natural)) this.mark(time);
          else this.marks = [{ at: time, left: 240, right: 240, voiced: false }];
        }
      }
      if (idle) continue;
      const out = now - 1 - this.delay;
      const slot = Math.floor(Math.max(0, out) / block) & (slots - 1);
      const voiced = this.voiced[slot] === 1;
      const period = this.periods[slot] || 240;
      let a = 0;
      let b = 0;
      for (let v = 0; v < this.voices.length; v++) {
        const voice = this.voices[v];
        const { spec, engine } = voice;
        const want = v === 0 ? spec.gain : spec.gain * this.harmony * (voiced ? 1 : 0.35);
        voice.level += (want - voice.level) * 0.004;
        let l = 0;
        let r = 0;
        if (voice.natural) {
          engine.step(this, out, v);
          l = engine.read(this.tapes[0], out, voice.formant);
          r = wide ? engine.read(this.tapes[1], out, voice.formant) : l;
          engine.sweep(out, voice.formant);
        } else {
          engine.step(this.ratios[v][slot] || 1, period);
          l = engine.read(this.tapes[0]);
          r = wide ? engine.read(this.tapes[1]) : l;
        }
        if (voice.wait) {
          const [x, y] = voice.late;
          x[now & 4095] = l;
          y[now & 4095] = r;
          l = x[(now - voice.wait) & 4095];
          r = y[(now - voice.wait) & 4095];
        }
        const pan = spec.pan ?? 0;
        a += l * voice.level * Math.min(1, 1 - pan);
        b += r * voice.level * Math.min(1, 1 + pan);
      }
      if (this.colored) {
        a = this.color(a, 0);
        b = this.color(b, 1);
      }
      if (output.length === 1) output[0][i] = (a + b) / 2;
      else {
        output[0][i] = a;
        output[1][i] = b;
      }
    }
    return true;
  }
}

registerProcessor("runo-tune", Tune);
