import { isTensor, readPickle, VoiceFileError, type Tensor } from "./pickle";
import { zipBody, zipEntries } from "./zip";

export type Floats = { shape: number[]; data: Float32Array };

export function halfToFloat(h: number) {
  const sign = h & 0x8000 ? -1 : 1;
  const exp = (h >> 10) & 0x1f;
  const frac = h & 0x3ff;
  if (exp === 0) return sign * frac * 2 ** -24;
  if (exp === 31) return frac ? NaN : sign * Infinity;
  return sign * (1 + frac / 1024) * 2 ** (exp - 15);
}

const readers: Record<string, { size: number; at: (b: Buffer, i: number) => number }> = {
  "torch.FloatStorage": { size: 4, at: (b, i) => b.readFloatLE(i) },
  "torch.DoubleStorage": { size: 8, at: (b, i) => b.readDoubleLE(i) },
  "torch.HalfStorage": { size: 2, at: (b, i) => halfToFloat(b.readUInt16LE(i)) },
  "torch.CharStorage": { size: 1, at: (b, i) => b.readInt8(i) },
};

const wide = new Float32Array(1);
const wideBits = new Uint32Array(wide.buffer);
readers["torch.BFloat16Storage"] = {
  size: 2,
  at: (b, i) => {
    wideBits[0] = b.readUInt16LE(i) << 16;
    return wide[0] as number;
  },
};

function storedFiles(zip: Buffer) {
  const files = new Map<string, Buffer>();
  for (const entry of zipEntries(zip)) {
    if (entry.packed !== 0) throw new VoiceFileError("That file is packed in a way PyTorch does not use");
    files.set(entry.name.slice(entry.name.indexOf("/") + 1), zipBody(zip, entry));
  }
  return files;
}

export const hasPickle = (zip: Buffer) => zipEntries(zip).some((e) => e.name === "data.pkl" || e.name.endsWith("/data.pkl"));

export function openPth(zip: Buffer) {
  const files = storedFiles(zip);
  const pickle = files.get("data.pkl");
  if (!pickle) throw new VoiceFileError("That is not a voice file");
  const order = files.get("byteorder")?.toString("utf8").trim();
  if (order && order !== "little") throw new VoiceFileError("That file was saved on a big endian machine, which is not supported");
  const root = readPickle(pickle);
  const floats = (value: unknown, what: string): Floats => {
    if (!isTensor(value)) throw new VoiceFileError(`That voice has no ${what}`);
    const { storage, offset, shape, stride } = value as Tensor;
    const reader = readers[storage?.kind];
    const raw = files.get(`data/${storage?.key}`);
    const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
    if (!reader || !raw || !whole(offset) || !Array.isArray(shape) || !Array.isArray(stride) || shape.length !== stride.length || ![...shape, ...stride].every(whole)) throw new VoiceFileError(`That voice has a ${what} Runo cannot read`);
    const total = shape.reduce((n, d) => n * d, 1);
    const last = shape.reduce((n, d, i) => n + Math.max(0, d - 1) * (stride[i] as number), offset);
    if (total > 0 && (last + 1) * reader.size > raw.length) throw new VoiceFileError("That file is cut short, upload it again");
    if (total * 4 > 1e9) throw new VoiceFileError(`That voice has a ${what} that is too big`);
    const data = new Float32Array(total);
    const spot = shape.map(() => 0);
    let from = offset;
    for (let i = 0; i < total; i++) {
      data[i] = reader.at(raw, from * reader.size);
      for (let d = shape.length - 1; d >= 0; d--) {
        spot[d] = (spot[d] as number) + 1;
        from += stride[d] as number;
        if ((spot[d] as number) < (shape[d] as number)) break;
        from -= (stride[d] as number) * (shape[d] as number);
        spot[d] = 0;
      }
    }
    return { shape, data };
  };
  return { root, floats };
}
