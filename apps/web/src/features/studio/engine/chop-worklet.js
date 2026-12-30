const { Tape } = globalThis.RunoParts;
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });
const clock = [{ name: "zero", defaultValue: 0, automationRate: "k-rate" }, param("spb", 0.5, 0.05, 6)];
const semis = (n) => Math.pow(2, n / 12);
const fastest = 4;

const rhythms = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
  [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0],
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
  [1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0],
];
const melodies = [
  [0],
  [0, 7],
  [0, 4],
  [0, 2, 4, 7],
  [7, 4, 2, 0],
  [0, 2, 4, 7, 4, 2],
  [0, -1, -2, -3, -4, -5, -6, -7],
  [0, 1, 2, 3, 4, 5, 6, 7],
  [0, 0, 4, 2, 0, 7, 4, 2],
  [0, 4, 2, 4, 5, 4, 2, 0],
  [7, 7, 5, 4, 2, 4, 0, 0],
];

function luck(seed, index, salt) {
  let h = Math.imul(seed + 1, 374761393) ^ Math.imul(index + 9973, 668265263) ^ Math.imul(salt + 17, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

class Deck {
  constructor() {
    this.level = 0;
    this.goal = 0;
    this.stop();
  }
  stop() {
    this.goal = 0;
    this.step = 1 / 96;
  }
  start(plan, step) {
    Object.assign(this, { from: 0, rate: 1, slow: 0, loop: 0, ends: Infinity, left: 1, right: 1, hold: 0, bits: 0, live: false, roll: false, lift: 0 }, plan);
    this.spot = 0;
    this.age = 0;
    this.turn = 0;
    this.level = 0;
    this.goal = 1;
    this.step = step;
    this.kept = [0, 0];
  }
}

class Chopper extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gone = false;
    this.port.onmessage = () => {
      this.gone = true;
    };
    this.tapes = [new Tape(2 ** 20), new Tape(2 ** 20)];
    this.decks = [new Deck(), new Deck(), new Deck()];
    this.deck = 0;
    this.index = null;
    this.quiet = 0;
    this.mask = -1;
    this.steps = [0];
  }
  scale(mask) {
    if (mask === this.mask) return;
    this.mask = mask;
    this.steps = [];
    for (let n = 0; n < 12; n++) if (mask === 0 || (mask >> n) & 1) this.steps.push(n);
    if (this.steps.length > 9) this.steps = [0, 2, 4, 5, 7, 9, 11];
  }
  degree(n) {
    const count = this.steps.length;
    const at = count === 7 ? n : Math.round((n * count) / 7);
    return this.steps[((at % count) + count) % count] - this.steps[0] + 12 * Math.floor(at / count);
  }
  play(plan, step) {
    const old = this.decks[this.deck];
    if (plan?.live && !plan.hold && !plan.ends && old.goal > 0 && old.live && !old.hold && old.ends === Infinity) return;
    for (const deck of this.decks) deck.stop();
    if (!plan) return;
    this.deck = (this.deck + 1) % this.decks.length;
    this.decks[this.deck].start(plan, step);
  }
  read(deck, out) {
    const { tapes } = this;
    const { now } = tapes[0];
    if (deck.goal > 0 && deck.age >= deck.ends) deck.stop();
    deck.level = deck.goal > deck.level ? Math.min(1, deck.level + deck.step) : Math.max(0, deck.level - deck.step);
    let edge = 1;
    let spot = deck.spot;
    if (deck.loop > 0) {
      const size = deck.roll ? Math.max(200, deck.loop / Math.pow(2, Math.floor(deck.turn / 2))) : deck.loop;
      if (deck.spot >= size) {
        deck.spot -= size;
        deck.turn++;
        spot = deck.spot;
      }
      const soft = Math.min(64, size / 4);
      if (deck.turn > 0) edge = Math.min(1, (spot + 1) / soft);
      edge = Math.min(edge, (size - spot) / soft);
    }
    const at = Math.min(now - 4, deck.from + (deck.back ? -spot : spot));
    if (!deck.hold || deck.age % deck.hold === 0) {
      deck.kept[0] = deck.live ? tapes[0].at(now - 1) : tapes[0].read(at);
      deck.kept[1] = deck.live ? tapes[1].at(now - 1) : tapes[1].read(at);
      if (deck.bits) for (let c = 0; c < 2; c++) deck.kept[c] = Math.round(deck.kept[c] * deck.bits) / deck.bits;
    }
    const level = deck.level * deck.level * (3 - 2 * deck.level) * Math.max(0, edge);
    out[0] += deck.kept[0] * level * deck.left;
    out[1] += deck.kept[1] * level * deck.right;
    deck.age++;
    deck.spot += deck.rate * (deck.lift ? semis(Math.min(12, deck.lift * deck.turn)) : 1);
    if (deck.slow) deck.rate = Math.max(0, deck.rate - deck.slow);
  }
  side(amount) {
    const lean = Math.max(-1, Math.min(1, amount));
    return { left: Math.min(1, 1 - lean), right: Math.min(1, 1 + lean) };
  }
  process([input], [output], p) {
    const [left, right = left] = input;
    const [outL, outR] = output;
    const frames = outL.length;
    this.quiet = left ? 0 : this.quiet + frames;
    if (this.quiet > sampleRate * 8) return !this.gone;
    this.scale(p.scale ? p.scale[0] : 4095);
    const beats = (currentTime - p.zero[0]) / p.spb[0];
    const step = 1 / (sampleRate * p.spb[0]);
    const push = 1 + (p.crunch ? p.crunch[0] * p.crunch[0] * 14 : 0);
    const calm = 1 / Math.pow(push, 0.6);
    const [wet, dry] = [p.wet[0], p.dry[0]];
    const pair = [0, 0];
    for (let k = 0; k < frames; k++) {
      const l = left ? left[k] : 0;
      const r = left ? right[k] : 0;
      this.tapes[0].push(l);
      this.tapes[1].push(r);
      const spot = this.spot(beats + k * step + 1e-6, p);
      if (spot.index !== this.index) {
        this.index = spot.index;
        this.plan(spot, sampleRate * p.spb[0], p);
      }
      pair[0] = 0;
      pair[1] = 0;
      for (const deck of this.decks) if (deck.level > 0 || deck.goal > 0) this.read(deck, pair);
      if (push > 1) for (let c = 0; c < 2; c++) pair[c] = Math.tanh(pair[c] * push) * calm;
      outL[k] = l * dry + pair[0] * wet;
      if (outR) outR[k] = r * dry + pair[1] * wet;
    }
    return !this.gone;
  }
}

class Chop extends Chopper {
  static get parameterDescriptors() {
    return [
      ...clock,
      param("size", 0.5, 0.03125, 4),
      param("fresh", 4, 1, 64),
      param("rhythm", 0, 0, 8),
      param("melody", 0, 0, 11),
      param("pitch", 0, -24, 24),
      param("gate", 0.8, 0.05, 1),
      param("smooth", 0.004, 0.0005, 0.1),
      param("reverse", 0, 0, 1),
      param("skip", 0, 0, 1),
      param("swing", 0, 0, 1),
      param("spread", 0.3, 0, 1),
      param("vary", 1, 1, 64),
      param("crunch", 0, 0, 1),
      param("scale", 4095, 0, 4095),
      param("wet", 1, 0, 1),
      param("dry", 0, 0, 1),
    ];
  }
  spot(beat, { size, swing }) {
    const [length] = size;
    const pair = Math.floor(beat / (2 * length));
    const into = beat - pair * 2 * length;
    const first = length * (1 + swing[0] * 0.5);
    this.at.index = pair * 2 + (into < first ? 0 : 1);
    this.at.into = into < first ? into : into - first;
    this.at.length = into < first ? first : 2 * length - first;
    return this.at;
  }
  at = { index: 0, into: 0, length: 0 };
  plan({ index, into, length }, beat, p) {
    const seed = Math.round(p.vary[0]);
    const { now } = this.tapes[0];
    const start = now - 1 - into * beat;
    const whole = p.size[0] * beat;
    const wrap = (list) => list[((index % list.length) + list.length) % list.length];
    const pattern = rhythms[Math.round(p.rhythm[0])];
    const sounds = pattern ? wrap(pattern) === 1 : luck(seed, ((index % 16) + 16) % 16, 1) < 0.62;
    if (!sounds || luck(seed, index, 2) < p.skip[0]) return this.play(null);
    const tune = melodies[Math.round(p.melody[0])];
    const degree = tune ? wrap(tune) : Math.floor(luck(seed, ((index % 32) + 32) % 32, 3) * 10) - 2;
    const rate = Math.min(fastest, semis(this.degree(degree) + p.pitch[0]));
    const back = luck(seed, index, 4) < p.reverse[0];
    const fresh = Math.round(p.fresh[0]);
    const need = Math.max(back ? 1 : 0, Math.ceil(rate - 1 - 1e-6));
    let age = ((index % fresh) + fresh) % fresh;
    while (age < need) age += fresh;
    const reach = whole * Math.max(1, rate);
    const from = start - age * whole;
    this.play({ from: back ? from + Math.min(age * whole, reach) : from, back, rate, live: age === 0 && !back && Math.abs(rate - 1) < 1e-6, ends: Math.max(64, length * beat * p.gate[0] - p.smooth[0] * sampleRate), ...this.side((luck(seed, index, 5) * 2 - 1) * p.spread[0]) }, 1 / Math.max(16, p.smooth[0] * sampleRate));
  }
}

const tricks = ["stutter", "roll", "reverse", "jump", "tape", "crush", "gap"];

class Glitch extends Chopper {
  static get parameterDescriptors() {
    return [
      ...clock,
      param("size", 0.5, 0.03125, 4),
      param("chance", 0.6, 0, 1),
      ...tricks.map((name) => param(name, 0.5, 0, 1)),
      param("range", 12, 0, 24),
      param("speed", 0.5, 0, 1),
      param("crunch", 0, 0, 1),
      param("spread", 0.4, 0, 1),
      param("gate", 1, 0.1, 1),
      param("vary", 1, 1, 64),
      param("loops", 0, 0, 64),
      param("scale", 4095, 0, 4095),
      param("wet", 1, 0, 1),
      param("dry", 0, 0, 1),
    ];
  }
  at = { index: 0, into: 0 };
  spot(beat, { size }) {
    this.at.index = Math.floor(beat / size[0]);
    this.at.into = beat - this.at.index * size[0];
    return this.at;
  }
  pick(seed, index, p) {
    let total = 0;
    for (const name of tricks) total += p[name][0];
    let left = luck(seed, index, 2) * total;
    for (const name of tricks) {
      left -= p[name][0];
      if (left < 0) return name;
    }
    return null;
  }
  plan({ index: spot, into }, beat, p) {
    const seed = Math.round(p.vary[0]);
    const every = Math.round(p.loops[0] / p.size[0]);
    const index = every > 0 ? ((spot % every) + every) % every : spot;
    const whole = p.size[0] * beat;
    const start = this.tapes[0].now - 1 - into * beat;
    const roll = (salt) => luck(seed, index, salt);
    const trick = roll(1) < p.chance[0] ? this.pick(seed, index, p) : null;
    const look = trick ? this.side((roll(5) * 2 - 1) * p.spread[0]) : {};
    const ends = trick ? Math.max(64, whole * p.gate[0] - 96) : Infinity;
    const jump = Math.min(fastest, semis(this.degree(Math.round((roll(6) * 2 - 1) * (p.range[0] / 12) * 7))));
    const cuts = [2, 3, 4, 6, 8, 12, 16][Math.min(6, Math.floor((roll(3) * 0.5 + p.speed[0] * 0.62) * 7))];
    const plans = {
      stutter: { from: start, loop: whole / cuts, lift: roll(7) < 0.3 ? Math.round(roll(8) * 4) - 1 : 0 },
      roll: { from: start, loop: whole / 4, roll: true, lift: p.range[0] / 12 },
      reverse: { from: start, back: true, rate: roll(7) < 0.25 ? 2 : 1 },
      jump: { from: start - Math.max(1, Math.ceil(jump - 1)) * whole, rate: jump },
      tape: { from: start, slow: 1 / Math.max(1, whole) },
      crush: { live: true, hold: 4 + Math.floor(roll(7) * 26), bits: 4 + Math.floor(roll(8) * 20) },
      gap: null,
    };
    if (trick === "gap") return this.play(null);
    this.play(trick ? { ...plans[trick], ...look, ends } : { live: true }, 1 / 96);
  }
}

registerProcessor("runo-chop", Chop);
registerProcessor("runo-glitch", Glitch);
