const { Tape, Tracker, Splice, Grains, block, slots } = globalThis.RunoParts;
const keep = (seconds) => (seconds < 0.0005 ? 0 : Math.exp(-block / (seconds * sampleRate)));
const climbs = [0, 2, 4, 5, 7, 9, 11, 12];
const falls = [0, -1, -3, -5, -7, -8, -10, -12];
const wrap = (n) => ((n % 12) + 12) % 12;
const reach = 0.09;
const looks = 9;
const waves = {
  sine: (p) => Math.sin(2 * Math.PI * p),
  triangle: (p) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5),
  saw: (p) => 1 - 2 * p,
  square: (p) => (p < 0.5 ? 1 : -1),
};

class Tune extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.quick = processorOptions.algorithm === "live";
    this.delay = this.quick ? 0 : Math.ceil(((0.081 + (processorOptions.extra ?? 0)) * sampleRate) / block) * block;
    this.ahead = this.quick ? 0 : Math.floor((0.0208 * sampleRate) / block) * block;
    this.tapes = [new Tape(16384), new Tape(16384)];
    this.mono = new Tape(16384);
    this.tracker = new Tracker(this.mono, this.quick ? 1 : 4, processorOptions.range);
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
    this.grip = 1;
    this.since = 0;
    this.phase = 0;
    this.luck = 0;
    this.seed = 4711;
    this.levels = new Float32Array(slots).fill(1);
    this.loudness = 1;
    this.knobs = {};
    this.filters = [new Float32Array(6), new Float32Array(6)];
    this.apply(processorOptions);
    this.curve = processorOptions.curve;
    this.port.onmessage = ({ data }) => {
      if (data === "stop") this.gone = true;
      else if (data === "watch") this.watched = true;
      else if (data.turn) this.turn(data.turn);
      else this.apply(data);
    };
  }
  turn(values) {
    const { amount, harmony } = Object.assign(this.knobs, values);
    this.pace = 0.003 + 0.108 * (1 - amount);
    this.hold = keep(this.pace);
    this.lead = this.quick ? 0 : 0.0085 * sampleRate * Math.min(1, (1 - amount) * 4);
    this.harmony = harmony;
  }
  follow(time) {
    const { step, turns } = this.curve;
    const i = Math.floor(time / sampleRate / step);
    if (i === this.place) return;
    this.place = i;
    this.turn(Object.fromEntries(Object.entries(turns).map(([key, list]) => [key, list[Math.min(list.length - 1, i)]])));
  }
  tell(time, note) {
    const target = note === null ? null : this.target;
    if (!this.watched || (target === this.told && (target === null || time - this.toldAt < 1024))) return;
    this.told = target;
    this.toldAt = time;
    this.port.postMessage({ at: currentTime + this.ahead / sampleRate, note, target });
  }
  apply({ notes, root, voices, algorithm, tone, knobs, bypass, steady, grains, picky, vibrato }) {
    this.allowed = notes;
    this.open = notes.every((on) => on === notes[0]);
    this.root = root;
    this.turn(knobs);
    this.bypass = bypass;
    this.steady = steady;
    this.vibrato = vibrato;
    this.tracker.doubt = 0.32 + (0.5 - (picky ?? 0.5)) * 0.36;
    this.tone = tone ?? {};
    this.colored = !!tone;
    const old = this.voices ?? [];
    this.ratios = voices.map((_, v) => this.ratios?.[v] ?? new Float32Array(slots).fill(1));
    this.voices = voices.map((spec, v) => {
      const natural = !this.quick && (algorithm === "natural" || !!grains || !!spec.natural || spec.formant !== undefined);
      const same = old[v]?.natural === natural ? old[v] : null;
      return {
        spec,
        natural,
        formant: same?.formant ?? this.sized(spec, 0),
        engine: same?.engine ?? (natural ? new Grains() : new Splice(this.delay)),
        interval: same?.interval ?? 0,
        level: same?.level ?? 0,
        late: same?.late ?? [new Float32Array(4096), new Float32Array(4096)],
        wait: Math.min(4095, Math.round(((spec.delay ?? 0) / 1000) * sampleRate)),
      };
    });
  }
  sized(spec, wide) {
    return Math.pow(2, Math.max(-12, Math.min(12, (spec.formant ?? 0) + (this.knobs.throat ?? 0) + wide)) / 12);
  }
  shape(wide) {
    for (const voice of this.voices) if (voice.natural) voice.formant += (this.sized(voice.spec, wide) - voice.formant) * 0.15;
  }
  allows(n) {
    const { aim } = this.knobs;
    return aim ? ((aim >> wrap(n)) & 1) === 1 : this.allowed[wrap(n)];
  }
  slow(time, note) {
    let sum = 0;
    let count = 0;
    for (let i = -looks; i <= looks; i++) {
      const near = i === 0 ? note : this.tracker.note(time + (i / looks) * reach * sampleRate);
      if (near === null || Math.abs(near - note) > 2.5) continue;
      sum += near;
      count++;
    }
    return sum / count;
  }
  grasp(off) {
    const { flex } = this.knobs;
    if (this.bypass?.[wrap(this.target)] && !this.knobs.aim) return 0;
    if (!flex) return 1;
    const edge = 1.2 - 1.05 * flex;
    const x = Math.max(0, Math.min(1, (Math.abs(off) * 2) / edge - 1));
    return 1 - x * x * (3 - 2 * x);
  }
  quiver(held) {
    const { vibrato } = this;
    const wave = vibrato && waves[vibrato.wave];
    if (!wave) return 0;
    if (held === 0) this.phase = 0;
    this.phase += (this.knobs.rate * (1 + vibrato.vary * 0.35 * this.luck) * block) / sampleRate;
    if (this.phase >= 1) {
      this.phase %= 1;
      this.seed = (this.seed * 16807) % 2147483647;
      this.luck = (this.seed / 2147483647) * 2 - 1;
    }
    const late = held - vibrato.onset;
    const rise = late <= 0 ? 0 : vibrato.rise ? Math.min(1, late / vibrato.rise) : 1;
    return rise * wave(this.phase) * (1 - vibrato.vary * 0.4 * Math.abs(this.luck));
  }
  choose(note) {
    let best = null;
    for (let n = Math.floor(note) - 6; n <= Math.floor(note) + 7; n++) {
      if (this.allows(n) && (best === null || Math.abs(n - note) < Math.abs(best - note))) best = n;
    }
    if (best === null) return Math.round(note);
    const { target } = this;
    if (target !== null && this.allows(target) && Math.abs(target - note) < Math.abs(best - note) + 0.44) return target;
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
    if (this.curve) this.follow(time);
    const note = this.hear(time);
    this.voiced[at] = note === null ? 0 : 1;
    if (note === null) {
      this.target = null;
      this.periods[at] = 0;
      for (const ratios of this.ratios) ratios[at] = 1;
      this.levels[at] = 1;
      this.shape(0);
      this.tell(time, null);
      return;
    }
    this.periods[at] = sampleRate / (440 * Math.pow(2, (note - 69) / 12));
    const onset = this.target === null;
    this.slope = onset ? 0 : this.slope * 0.9 + (note - this.before) * 0.1;
    this.before = note;
    const soon = this.quick ? note + this.slope * 10 : (this.lead && this.tracker.note(time + this.lead)) || note;
    const heard = Math.abs(soon - note) < 1.5 ? soon : note;
    const { humanize, natural, detune, depth, transpose } = this.knobs;
    const lean = detune / 100;
    const calm = natural || this.steady ? this.slow(time, note) : heard;
    const last = this.target;
    this.target = this.choose((this.steady ? calm : heard) - lean);
    this.tell(time, heard);
    if (this.target !== last) this.since = time;
    const held = (time - this.since) / sampleRate;
    const off = heard - this.target - lean;
    const grip = this.grasp(off);
    this.grip = onset ? grip : this.grip + (grip - this.grip) * 0.08;
    const hold = humanize ? keep(this.pace + humanize * 0.3 * Math.max(0, Math.min(1, (held - 0.1) * 4))) : this.hold;
    const miss = off * this.grip;
    this.error = onset ? miss * (1 - hold) : miss + (this.error - miss) * hold;
    const quiver = this.quiver(held);
    const alive = natural > 0 ? (heard - calm) * natural : natural < 0 ? (off - this.error) * natural : 0;
    const shift = alive - this.error + (quiver * depth) / 100;
    this.levels[at] = 1 + quiver * (this.vibrato?.swell ?? 0) * 0.6;
    this.shape(quiver * (this.vibrato?.open ?? 0) * 3);
    const clock = time / sampleRate;
    this.voices.forEach((voice, v) => {
      const { spec } = voice;
      let want = spec.semitones ?? 0;
      if (spec.steps) want += this.climb(this.target, spec.steps) - this.target;
      if (spec.fixed !== undefined) {
        const home = this.root + 12 * Math.round((this.target - this.root) / 12);
        want += this.climb(home, spec.fixed) + lean - note - shift + (quiver * depth) / 100;
      }
      voice.interval = onset || spec.fixed !== undefined ? want : want + (voice.interval - want) * 0.96;
      let semitones = shift + voice.interval + transpose;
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
      this.loudness += (this.levels[slot] - this.loudness) * 0.02;
      a *= this.loudness;
      b *= this.loudness;
      if (output.length === 1) output[0][i] = (a + b) / 2;
      else {
        output[0][i] = a;
        output[1][i] = b;
      }
    }
    return true;
  }
}

globalThis.RunoTune = Tune;
registerProcessor("runo-tune", Tune);
