export function tempoOf(data: Float32Array, sampleRate: number) {
  const hop = 512;
  const rate = sampleRate / hop;
  const flux: number[] = [];
  let previous = 0;
  let low = 0;
  for (let i = 0; i + hop <= Math.min(data.length, sampleRate * 120); i += hop) {
    let energy = 0;
    for (let k = 0; k < hop; k++) {
      const x = data[i + k] as number;
      low += 0.03 * (x - low);
      energy += low * low * 6 + (x - low) * (x - low);
    }
    const level = Math.log(1e-6 + energy);
    flux.push(Math.max(0, level - previous));
    previous = level;
  }
  const mean = flux.reduce((a, b) => a + b, 0) / Math.max(1, flux.length);
  const centered = flux.map((x) => x - mean);
  let best = 0;
  let bestBpm = 0;
  for (let bpm = 60; bpm <= 190; bpm += 0.25) {
    const lag = (60 / bpm) * rate;
    let score = 0;
    for (const m of [1, 2, 4]) {
      const at = lag * m;
      const whole = Math.floor(at);
      const f = at - whole;
      let sum = 0;
      for (let i = 0; i + whole + 1 < centered.length; i++) sum += (centered[i] as number) * ((centered[i + whole] as number) * (1 - f) + (centered[i + whole + 1] as number) * f);
      score += sum / Math.max(1, centered.length - whole);
    }
    score *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.7, 2));
    if (score > best) {
      best = score;
      bestBpm = bpm;
    }
  }
  if (!bestBpm) return null;
  const whole = Math.round(bestBpm);
  return Math.abs(whole - bestBpm) <= 0.5 ? whole : bestBpm;
}
