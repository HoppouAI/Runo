import { VoiceFileError } from "./pickle";

export type GgufValue = { type: "u32"; value: number } | { type: "f32"; value: number } | { type: "text"; value: string } | { type: "texts"; value: string[] } | { type: "ints"; value: number[] };
export type GgufTensor = { name: string; dims: number[]; half: boolean; whole: boolean; offset: number };
export type NewTensor = { name: string; dims: number[]; half: boolean; whole?: boolean; body: Buffer };

const align = 32;
const pad = (n: number) => Math.ceil(n / align) * align;

const bits = new Float32Array(1);
const word = new Uint32Array(bits.buffer);

export function toHalf(value: number) {
  bits[0] = value;
  const w = word[0] as number;
  const sign = (w >>> 16) & 0x8000;
  const exp = (w >>> 23) & 0xff;
  const frac = w & 0x7fffff;
  if (exp === 0xff) return sign | 0x7c00 | (frac ? 0x200 : 0);
  const e = exp - 112;
  if (e >= 31) return sign | 0x7c00;
  if (e <= 0) {
    if (e < -10) return sign;
    const m = frac | 0x800000;
    const shift = 14 - e;
    const out = m >>> shift;
    const rest = m & ((1 << shift) - 1);
    const middle = 1 << (shift - 1);
    return sign | (out + (rest > middle || (rest === middle && out & 1) ? 1 : 0));
  }
  const out = (e << 10) | (frac >>> 13);
  const rest = frac & 0x1fff;
  return sign | (out + (rest > 0x1000 || (rest === 0x1000 && out & 1) ? 1 : 0));
}

const wholeType = 27;
const cellBytes = ({ dims, half, whole }: GgufTensor) => dims.reduce((n, d) => n * d, 1) * (whole ? 8 : half ? 2 : 4);

export function packTensor(data: Float32Array, half: boolean) {
  if (!half) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const out = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = toHalf(data[i] as number);
  return Buffer.from(out.buffer);
}

export function writeGguf(arch: string, meta: [string, GgufValue][], tensors: NewTensor[]): Buffer[] {
  const head: Buffer[] = [];
  const u32 = (v: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v);
    head.push(b);
  };
  const u64 = (v: number) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(BigInt(v));
    head.push(b);
  };
  const text = (v: string) => {
    const b = Buffer.from(v, "utf8");
    u64(b.length);
    head.push(b);
  };
  head.push(Buffer.from("GGUF"));
  u32(3);
  u64(tensors.length);
  u64(meta.length + 1);
  for (const [key, v] of [["general.architecture", { type: "text", value: arch }] as [string, GgufValue], ...meta]) {
    text(key);
    if (v.type === "u32") (u32(4), u32(v.value));
    else if (v.type === "f32") {
      u32(6);
      const b = Buffer.alloc(4);
      b.writeFloatLE(v.value);
      head.push(b);
    } else if (v.type === "text") (u32(8), text(v.value));
    else if (v.type === "ints") {
      u32(9);
      u32(4);
      u64(v.value.length);
      v.value.forEach(u32);
    } else {
      u32(9);
      u32(8);
      u64(v.value.length);
      v.value.forEach(text);
    }
  }
  let offset = 0;
  for (const t of tensors) {
    text(t.name);
    u32(t.dims.length);
    t.dims.forEach(u64);
    u32(t.whole ? wholeType : t.half ? 1 : 0);
    u64(offset);
    offset += pad(t.body.length);
  }
  const start = head.reduce((n, b) => n + b.length, 0);
  head.push(Buffer.alloc(pad(start) - start));
  return [...head, ...tensors.flatMap((t) => [t.body, Buffer.alloc(pad(t.body.length) - t.body.length)])];
}

const plain: Record<number, number> = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };

export function readGguf(file: Buffer, onlyFacts = false) {
  const wrong = () => new VoiceFileError("That .gguf is damaged or cut short");
  let at = 0;
  const need = (n: number) => {
    if (n < 0 || at + n > file.length) throw wrong();
    at += n;
    return at - n;
  };
  const u32 = () => file.readUInt32LE(need(4));
  const u64 = () => {
    const v = Number(file.readBigUInt64LE(need(8)));
    if (v > 1e12) throw wrong();
    return v;
  };
  const text = () => {
    const n = u64();
    const from = need(n);
    return file.toString("utf8", from, from + n);
  };
  if (file.length < 24 || file.toString("ascii", 0, 4) !== "GGUF") throw new VoiceFileError("That is not a .gguf file");
  at = 4;
  if (u32() < 2) throw wrong();
  const tensorCount = u64();
  const metaCount = u64();
  if (tensorCount > 5000 || metaCount > 500) throw wrong();
  const meta = new Map<string, unknown>();
  for (let i = 0; i < metaCount; i++) {
    const key = text();
    const type = u32();
    if (type === 4) meta.set(key, u32());
    else if (type === 5) meta.set(key, file.readInt32LE(need(4)));
    else if (type === 7) meta.set(key, file[need(1)] === 1);
    else if (type === 10 || type === 11) meta.set(key, u64());
    else if (type === 6) meta.set(key, file.readFloatLE(need(4)));
    else if (type === 8) meta.set(key, text());
    else if (type === 9) {
      const of = u32();
      const count = u64();
      if (count > 100_000) throw wrong();
      if (of === 8) meta.set(key, Array.from({ length: count }, text));
      else if (plain[of]) need(count * (plain[of] as number));
      else throw wrong();
    } else if (plain[type]) need(plain[type] as number);
    else throw wrong();
  }
  const tensors: GgufTensor[] = [];
  if (onlyFacts) return { meta, tensors, start: 0 };
  for (let i = 0; i < tensorCount; i++) {
    const name = text();
    const rank = u32();
    if (rank > 4) throw wrong();
    const dims = Array.from({ length: rank }, u64);
    const type = u32();
    if (type > 1 && type !== wholeType) throw new VoiceFileError("That voice is stored in a format Runo does not read, convert it again");
    tensors.push({ name, dims, half: type === 1, whole: type === wholeType, offset: u64() });
  }
  const start = pad(at);
  for (const t of tensors) if (t.offset % align || start + t.offset + cellBytes(t) > file.length) throw wrong();
  if (new Set(tensors.map((t) => t.name)).size !== tensors.length) throw wrong();
  return { meta, tensors, start };
}
