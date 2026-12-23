export const peakStep = 256;
export type Peaks = { min: Float32Array; max: Float32Array };

export function measurePeaks(channels: Float32Array[]): Peaks {
  const length = channels[0]?.length ?? 0;
  const count = Math.ceil(length / peakStep);
  const min = new Float32Array(count);
  const max = new Float32Array(count);
  for (const data of channels) {
    for (let i = 0; i < count; i++) {
      let low = min[i] as number;
      let high = max[i] as number;
      const end = Math.min(length, (i + 1) * peakStep);
      for (let k = i * peakStep; k < end; k++) {
        const x = data[k] as number;
        if (x < low) low = x;
        else if (x > high) high = x;
      }
      min[i] = low;
      max[i] = high;
    }
  }
  return { min, max };
}
