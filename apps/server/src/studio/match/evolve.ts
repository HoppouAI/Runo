type Row = Float64Array;

const row = (n: number, fill = 0) => new Float64Array(n).fill(fill);
const at = (data: ArrayLike<number>, i: number) => data[i] as number;

export function seeded(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function eigen(source: Row[]) {
  const n = source.length;
  const a = source.map((r) => Float64Array.from(r));
  const v = Array.from({ length: n }, (_, i) => {
    const r = row(n);
    r[i] = 1;
    return r;
  });
  for (let sweep = 0; sweep < 30; sweep++) {
    let rest = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) rest += at(a[i] as Row, j) ** 2;
    if (rest < 1e-18) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const ap = a[p] as Row;
        const aq = a[q] as Row;
        const off = at(ap, q);
        if (Math.abs(off) < 1e-15) continue;
        const theta = (at(aq, q) - at(ap, p)) / (2 * off);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (const r of a) {
          const [x, y] = [at(r, p), at(r, q)];
          r[p] = c * x - s * y;
          r[q] = s * x + c * y;
        }
        for (let k = 0; k < n; k++) {
          const [x, y] = [at(ap, k), at(aq, k)];
          ap[k] = c * x - s * y;
          aq[k] = s * x + c * y;
        }
        for (const r of v) {
          const [x, y] = [at(r, p), at(r, q)];
          r[p] = c * x - s * y;
          r[q] = s * x + c * y;
        }
      }
    }
  }
  return { values: a.map((r, i) => Math.max(1e-12, at(r, i))), vectors: v };
}

export function evolution(start: number[], { step, size, random }: { step: number; size: number; random: () => number }) {
  const n = start.length;
  const half = Math.floor(size / 2);
  const raw = Array.from({ length: half }, (_, i) => Math.log(half + 0.5) - Math.log(i + 1));
  const total = raw.reduce((a, b) => a + b, 0);
  const weights = raw.map((w) => w / total);
  const power = 1 / weights.reduce((sum, w) => sum + w * w, 0);
  const cs = (power + 2) / (n + power + 5);
  const cc = (4 + power / n) / (n + 4 + (2 * power) / n);
  const c1 = 2 / ((n + 1.3) ** 2 + power);
  const cm = Math.min(1 - c1, (2 * (power - 2 + 1 / power)) / ((n + 2) ** 2 + power));
  const damp = 1 + cs + 2 * Math.max(0, Math.sqrt((power - 1) / (n + 1)) - 1);
  const usual = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  let center = Float64Array.from(start);
  let sigma = step;
  let spread = Array.from({ length: n }, (_, i) => {
    const r = row(n);
    r[i] = 1;
    return r;
  });
  let axes = eigen(spread);
  let pathS = row(n);
  let pathC = row(n);
  let round = 0;

  return {
    center: () => [...center],
    move: (by: (x: number, i: number) => number) => {
      center = center.map(by);
    },
    ask: () =>
      Array.from({ length: size }, () => {
        const z = axes.values.map((value) => Math.sqrt(value) * normal());
        return Array.from({ length: n }, (_, i) => at(center, i) + sigma * z.reduce((sum, x, k) => sum + at(axes.vectors[i] as Row, k) * x, 0));
      }),
    tell: (tried: { x: number[]; score: number }[]) => {
      round++;
      const best = [...tried].sort((a, b) => a.score - b.score).slice(0, half);
      const old = center;
      center = Float64Array.from({ length: n }, (_, i) => best.reduce((sum, b, k) => sum + at(weights, k) * at(b.x, i), 0));
      const y = Float64Array.from({ length: n }, (_, i) => (at(center, i) - at(old, i)) / sigma);
      const turned = axes.values.map((value, k) => y.reduce((sum, x, i) => sum + at(axes.vectors[i] as Row, k) * x, 0) / Math.sqrt(value));
      const whitened = Float64Array.from({ length: n }, (_, i) => turned.reduce((sum, x, k) => sum + at(axes.vectors[i] as Row, k) * x, 0));
      pathS = pathS.map((p, i) => (1 - cs) * p + Math.sqrt(cs * (2 - cs) * power) * at(whitened, i));
      const length = Math.sqrt(pathS.reduce((sum, p) => sum + p * p, 0));
      const calm = length / Math.sqrt(1 - (1 - cs) ** (2 * round)) < (1.4 + 2 / (n + 1)) * usual ? 1 : 0;
      pathC = pathC.map((p, i) => (1 - cc) * p + calm * Math.sqrt(cc * (2 - cc) * power) * at(y, i));
      spread = spread.map((r, i) =>
        r.map((c, j) => {
          const rank = best.reduce((sum, b, k) => sum + at(weights, k) * (at(b.x, i) - at(old, i)) * (at(b.x, j) - at(old, j)), 0) / sigma / sigma;
          return (1 - c1 - cm) * c + c1 * (at(pathC, i) * at(pathC, j) + (1 - calm) * cc * (2 - cc) * c) + cm * rank;
        }),
      );
      sigma *= Math.exp((cs / damp) * (length / usual - 1));
      sigma = Math.min(0.4, Math.max(0.005, sigma));
      if (round % 2 === 0) axes = eigen(spread);
    },
  };
}
