import { isTensor, readPickle, VoiceFileError, type Tensor } from "./pickle";

export type Floats = { shape: number[]; data: Float32Array };

const maxEntries = 5000;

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
  const from = Math.max(0, zip.length - 66000);
  const end = zip.subarray(from).lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new VoiceFileError("That is not a voice file saved by HSVC");
  const tail = from + end;
  const count = zip.readUInt16LE(tail + 10);
  let at = zip.readUInt32LE(tail + 16);
  if (count > maxEntries) throw new VoiceFileError("That file has too many parts to be a voice");
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) throw new VoiceFileError("That file is damaged");
    const packed = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (packed !== 0 || local + 30 > zip.length) throw new VoiceFileError("That file is packed in a way HSVC does not use");
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (start + size > zip.length) throw new VoiceFileError("That file is cut short, upload it again");
    files.set(name.slice(name.indexOf("/") + 1), zip.subarray(start, start + size));
  }
  return files;
}

export function openPth(zip: Buffer) {
  const files = storedFiles(zip);
  const pickle = files.get("data.pkl");
  if (!pickle) throw new VoiceFileError("That is not a voice file saved by HSVC");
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
