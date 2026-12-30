const longest = 8;
const soft = 0.08;
const param = (name, defaultValue, minValue, maxValue, automationRate = "k-rate") => ({ name, defaultValue, minValue, maxValue, automationRate });

class TapeStop extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param("stopped", 0, -1, 2, "a-rate"), param("fall", 1, 0, longest), param("rise", 0, 0, longest), param("bend", 1, 0.2, 5)];
  }
  constructor() {
    super();
    this.size = 2 ** Math.ceil(Math.log2((longest + 2) * sampleRate));
    this.data = [new Float32Array(this.size), new Float32Array(this.size)];
    this.at = 0;
    this.last = null;
    this.mode = "play";
    this.head = 0;
    this.speed = 1;
    this.from = 1;
    this.way = 0;
    this.out = [0, 0];
    this.held = [0, 0];
    this.close = 0;
    this.fade = Math.round(sampleRate * 0.005);
    this.gone = false;
    this.port.onmessage = () => {
      this.gone = true;
    };
  }
  read(side, late) {
    const data = this.data[side];
    const last = this.size - 1;
    const pos = this.at - late;
    const i = Math.floor(pos);
    const t = pos - i;
    const b = data[i & last];
    const c = data[(i + 1) & last];
    if (late < 2) return late <= 0 ? data[this.at & last] : b + (c - b) * t;
    const a = data[(i - 1) & last];
    const d = data[(i + 2) & last];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  turn(value, rise) {
    const first = this.last === null;
    const old = this.last ?? 0;
    this.last = value;
    const stop = value > 0.5;
    if (first || (value > 1.5 && old <= 1.5) || (value < -0.5 && old >= -0.5)) return this.go(stop ? "still" : "play");
    if (stop === old > 0.5) return;
    if (stop) {
      if (this.mode === "play") this.head = this.at - 1;
      this.from = this.mode === "play" ? 1 : this.speed;
      this.way = 0;
      this.mode = "fall";
    } else if (rise <= 0) this.go("play");
    else {
      this.from = this.mode === "still" ? 0 : this.speed;
      this.way = 0;
      this.go("rise");
    }
  }
  go(mode) {
    this.mode = mode;
    this.close = -1;
  }
  step(fall, rise, bend) {
    if (this.mode === "fall") {
      this.way += 1 / Math.max(1, fall * sampleRate);
      if (this.way >= 1) {
        this.mode = "still";
        this.speed = 0;
        return;
      }
      this.head += this.speed;
      this.speed = this.from * (bend === 1 ? 1 - this.way : Math.pow(1 - this.way, bend));
      return;
    }
    this.way += 1 / Math.max(1, rise * sampleRate);
    if (this.way >= 1) {
      this.mode = "play";
      this.speed = 1;
      return;
    }
    const left = 1 - this.way;
    const missing = 1 - this.from;
    this.speed = 1 - missing * left * (1 - 3 * this.way);
    this.head = this.at - missing * rise * sampleRate * this.way * left * left;
  }
  process([input], [output], p) {
    const [left, right = left] = input;
    const { stopped } = p;
    const [fall, rise, bend] = [p.fall[0], p.rise[0], p.bend[0]];
    const [a, b] = this.data;
    const last = this.size - 1;
    for (let k = 0; k < output[0].length; k++) {
      const spot = this.at & last;
      a[spot] = left ? left[k] : 0;
      b[spot] = left ? right[k] : 0;
      const value = stopped.length > 1 ? stopped[k] : stopped[0];
      const first = this.last === null;
      if (value !== this.last) this.turn(value, rise);
      if (this.mode === "fall" || this.mode === "rise") this.step(fall, rise, bend);
      const moving = this.mode === "fall" || this.mode === "rise";
      const gain = moving ? Math.min(1, this.speed / soft) : this.mode === "play" ? 1 : 0;
      const jump = this.close < 0;
      if (jump) this.close = first ? 0 : this.fade;
      const share = this.close / this.fade;
      const old = share * share * (3 - 2 * share);
      for (let side = 0; side < 2; side++) {
        const heard = gain === 0 ? 0 : (moving ? this.read(side, this.at - this.head) : this.data[side][spot]) * gain;
        if (jump) this.held[side] = this.out[side];
        this.out[side] = this.close > 0 ? heard + (this.held[side] - heard) * old : heard;
        if (output[side]) output[side][k] = this.out[side];
      }
      if (this.close > 0) this.close--;
      this.at++;
    }
    return !this.gone;
  }
}

registerProcessor("runo-tape-stop", TapeStop);
