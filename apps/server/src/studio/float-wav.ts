export function parseFloatWav(wav: Buffer) {
  let channels = 0;
  let sampleRate = 0;
  for (let at = 12; at + 8 <= wav.length; ) {
    const name = wav.toString("latin1", at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    const start = at + 8;
    if (name === "fmt ") {
      channels = wav.readUInt16LE(start + 2);
      sampleRate = wav.readUInt32LE(start + 4);
    }
    if (name === "data") {
      if (channels < 1) break;
      const bytes = Math.min(size, wav.length - start);
      const samples = new Float32Array(wav.buffer.slice(wav.byteOffset + start, wav.byteOffset + start + bytes - (bytes % 4)));
      const frames = Math.floor(samples.length / channels);
      const split = Array.from({ length: channels }, (_, c) => {
        const out = new Float32Array(frames);
        for (let i = 0; i < frames; i++) out[i] = samples[i * channels + c] as number;
        return out;
      });
      return { channels: split, sampleRate };
    }
    at = start + size + (size % 2);
  }
  throw new Error("That audio file could not be read");
}
