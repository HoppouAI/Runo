class Chaser {
  constructor(tape) {
    this.tape = tape;
    this.period = 0;
    this.sums = new Float64Array(256);
  }
  follow(rough) {
    if (!rough) return (this.period = 0);
    const { tape, sums } = this;
    const { data, mask } = tape;
    const near = this.period && Math.abs(Math.log2(this.period / rough)) < 0.2;
    const guess = near ? this.period : rough;
    const span = Math.max(110, Math.round(guess * 1.2));
    const reach = Math.min(60, Math.max(4, Math.round(guess * 0.05)));
    const middle = Math.round(guess);
    const last = tape.now - 1;
    let energy = 1e-9;
    for (let k = 0; k < span; k += 2) energy += data[(last - k) & mask] ** 2;
    let best = 0;
    for (let i = 0; i <= reach * 2; i++) {
      const lag = middle - reach + i;
      let sum = 0;
      for (let k = 0; k < span; k += 2) {
        const d = data[(last - k) & mask] - data[(last - k - lag) & mask];
        sum += d * d;
      }
      sums[i] = sum;
      if (sum < sums[best]) best = i;
    }
    if (sums[best] / energy > 0.7) return (this.period = near ? this.period : rough);
    let fine = middle - reach + best;
    if (best > 0 && best < reach * 2) {
      const bend = sums[best - 1] + sums[best + 1] - 2 * sums[best];
      if (bend > 0) fine += (sums[best - 1] - sums[best + 1]) / (2 * bend);
    }
    this.period = near ? this.period + (fine - this.period) * 0.6 : fine;
    return this.period;
  }
}

globalThis.RunoChaser = Chaser;
