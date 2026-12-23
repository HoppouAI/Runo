export type StretchJob = { id: number; channels: Float32Array[]; sampleRate: number; rate: number; semitones: number; reversed: boolean };
export type StretchDone = { id: number; channels: Float32Array[] };

const at = (data: Float32Array, i: number) => data[i] ?? 0;

function stretch(channels: Float32Array[], factor: number, sampleRate: number) {
  const first = channels[0] as Float32Array;
  const length = first.length;
  const frame = Math.round(sampleRate * 0.05);
  const hop = frame >> 1;
  const reach = Math.round(sampleRate * 0.012);
  const step = 8;
  const mono = new Float32Array(length);
  for (const c of channels) for (let i = 0; i < length; i++) mono[i] = at(mono, i) + at(c, i);
  const small = new Float32Array(Math.ceil(length / step));
  for (let i = 0; i < small.length; i++) {
    let sum = 0;
    for (let k = 0; k < step; k++) sum += at(mono, i * step + k);
    small[i] = sum;
  }
  const window = new Float32Array(frame);
  for (let i = 0; i < frame; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame);
  const total = Math.max(1, Math.round(length * factor));
  const out = channels.map(() => new Float32Array(total + frame));
  let previous = -hop;
  for (let to = -hop; to < total; to += hop) {
    const ideal = Math.round(to / factor);
    let from = ideal;
    if (to >= 0) {
      const wanted = previous + hop;
      let best = -Infinity;
      for (let shift = -reach; shift <= reach; shift += step) {
        const a = Math.round((ideal + shift) / step);
        const b = Math.round(wanted / step);
        let score = 0;
        let energy = 1e-6;
        for (let k = 0; k < hop / step; k++) {
          const x = at(small, a + k);
          score += x * at(small, b + k);
          energy += x * x;
        }
        score /= Math.sqrt(energy);
        if (score > best) {
          best = score;
          from = ideal + shift;
        }
      }
      const rough = from;
      best = -Infinity;
      for (let shift = -step; shift <= step; shift++) {
        let score = 0;
        for (let k = 0; k < hop; k += 3) score += at(mono, rough + shift + k) * at(mono, wanted + k);
        if (score > best) {
          best = score;
          from = rough + shift;
        }
      }
    }
    channels.forEach((c, n) => {
      const target = out[n] as Float32Array;
      for (let k = Math.max(0, -to); k < frame; k++) target[to + k] = at(target, to + k) + at(c, from + k) * (window[k] as number);
    });
    previous = from;
  }
  return out.map((c) => c.slice(0, total));
}

function resample(data: Float32Array, ratio: number) {
  const out = new Float32Array(Math.max(1, Math.round(data.length / ratio)));
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const k = Math.floor(pos);
    const f = pos - k;
    const a = at(data, k - 1);
    const b = at(data, k);
    const c = at(data, k + 1);
    const d = at(data, k + 2);
    out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  return out;
}

function processAudio(job: Omit<StretchJob, "id">) {
  const pitch = Math.pow(2, job.semitones / 12);
  const factor = pitch / job.rate;
  let channels = Math.abs(factor - 1) < 1e-4 ? job.channels : stretch(job.channels, factor, job.sampleRate);
  if (Math.abs(pitch - 1) > 1e-4) channels = channels.map((c) => resample(c, pitch));
  if (job.reversed) channels = channels.map((c) => c.slice().reverse());
  return channels;
}

self.onmessage = (e: MessageEvent<StretchJob>) => {
  const channels = processAudio(e.data);
  const done: StretchDone = { id: e.data.id, channels };
  (self as unknown as Worker).postMessage(done, channels.map((c) => c.buffer));
};
