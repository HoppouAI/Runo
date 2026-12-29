const rate = 48000;

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j] as number, re[i] as number];
      [im[i], im[j]] = [im[j] as number, im[i] as number];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    for (let k = 0; k < half; k++) {
      const angle = (-2 * Math.PI * k) / len;
      const wr = Math.cos(angle);
      const wi = Math.sin(angle);
      for (let a = k; a < n; a += len) {
        const b = a + half;
        const xr = (re[b] as number) * wr - (im[b] as number) * wi;
        const xi = (re[b] as number) * wi + (im[b] as number) * wr;
        re[b] = (re[a] as number) - xr;
        im[b] = (im[a] as number) - xi;
        re[a] = (re[a] as number) + xr;
        im[a] = (im[a] as number) + xi;
      }
    }
  }
}

function melFrequencies(count: number, top: number) {
  const step = 200 / 3;
  const knee = 1000;
  const logStep = Math.log(6.4) / 27;
  const topMel = top < knee ? top / step : knee / step + Math.log(top / knee) / logStep;
  return Array.from({ length: count }, (_, i) => {
    const mel = (topMel * i) / (count - 1);
    return mel >= knee / step ? knee * Math.exp(logStep * (mel - knee / step)) : mel * step;
  });
}

export function filterTables(bands: number, nFft: number, win: number) {
  const bins = nFft / 2 + 1;
  const centers = melFrequencies(bands, rate / 2);
  centers[0] = 0;
  centers[bands - 1] = rate / 2;
  const basis = Array.from({ length: bands }, () => new Float64Array(bins));
  for (let b = 0, k = 0; k < bins; k++) {
    const f = (rate / 2) * (k / (bins - 1));
    while (b < bands - 2 && f > (centers[b + 1] as number)) b++;
    const low = centers[b] as number;
    const t = Math.min(1, (f - low) / ((centers[b + 1] as number) - low));
    (basis[b] as Float64Array)[k] = 1 - t;
    (basis[b + 1] as Float64Array)[k] = t;
  }
  const erb = new Float32Array(bins * bands);
  const phase = new Float32Array(bins * bands);
  basis.forEach((row, b) => {
    const re = new Float64Array(nFft);
    const im = new Float64Array(nFft);
    for (let k = 0; k < bins; k++) {
      re[k] = row[k] as number;
      if (k > 0 && k < nFft / 2) re[nFft - k] = row[k] as number;
    }
    fft(re, im);
    for (let q = 0; q < nFft; q++) {
      const fold = q === 0 || q === nFft / 2 ? 1 : q < nFft / 2 ? 2 : 0;
      const lifter = q < win / 2 ? 0.5 * (1 + Math.cos((Math.PI * q) / (win / 2))) : 0;
      re[q] = ((re[q] as number) / nFft) * fold * lifter;
      im[q] = 0;
    }
    fft(re, im);
    for (let k = 0; k < bins; k++) {
      erb[k * bands + b] = row[k] as number;
      phase[k * bands + b] = im[k] as number;
    }
  });
  return { erb, phase };
}

export function frequencyCoords(count: number) {
  const hz = melFrequencies(count, rate / 2);
  return Float32Array.from([...hz.map((f) => (f / 24000) * 2 - 1), ...hz.map((f) => (Math.log1p(f / 200) / Math.log1p(120)) * 2 - 1)]);
}
