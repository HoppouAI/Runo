const lowest = 27;
const highest = 1500;
const clear = 0.12;
const quietest = 2e-6;

export function findPitch(data: Float32Array, rate: number) {
  let energy = 0;
  for (const x of data) energy += x * x;
  if (energy / data.length < quietest) return null;
  const half = data.length >> 1;
  const longest = Math.min(half, Math.floor(rate / lowest));
  const scores = new Float32Array(longest + 1).fill(1);
  let running = 0;
  for (let lag = 1; lag <= longest; lag++) {
    let sum = 0;
    for (let i = 0; i < half; i++) sum += ((data[i] as number) - (data[i + lag] as number)) ** 2;
    running += sum;
    scores[lag] = (sum * lag) / Math.max(1e-9, running);
  }
  for (let lag = Math.floor(rate / highest); lag < longest; lag++) {
    if ((scores[lag] as number) > clear) continue;
    while (lag + 1 < longest && (scores[lag + 1] as number) < (scores[lag] as number)) lag++;
    const [a, b, c] = [scores[lag - 1] as number, scores[lag] as number, scores[lag + 1] as number];
    const bend = a + c - 2 * b;
    return rate / (lag + (bend > 0 ? (a - c) / (2 * bend) : 0));
  }
  return null;
}
