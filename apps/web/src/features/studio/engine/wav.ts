export function encodeWav(channels: Float32Array[], sampleRate: number, bits: 16 | 24 = 24) {
  const frames = channels[0]?.length ?? 0;
  const bytes = bits / 8;
  const block = channels.length * bytes;
  const data = new Uint8Array(44 + frames * block);
  const view = new DataView(data.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + frames * block, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * block, true);
  view.setUint16(32, block, true);
  view.setUint16(34, bits, true);
  text(36, "data");
  view.setUint32(40, frames * block, true);
  const top = bits === 16 ? 32767 : 8388607;
  channels.forEach((samples, c) => {
    let at = 44 + c * bytes;
    for (let i = 0; i < frames; i++) {
      const x = samples[i] as number;
      const v = Math.round((x > 1 ? 1 : x < -1 ? -1 : x) * top);
      data[at] = v;
      data[at + 1] = v >> 8;
      if (bytes === 3) data[at + 2] = v >> 16;
      at += block;
    }
  });
  return new Blob([data], { type: "audio/wav" });
}
