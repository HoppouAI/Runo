import { VoiceFileError } from "./pickle";

export type VoiceIndex = { width: number; count: number; lists: number; probes: number; centroids: Buffer | null; offsets: Buffer | null; vectors: Buffer; ids: Buffer };

const maxVectors = 4_000_000;
const maxLists = 1_000_000;
const flat = ["IxF2", "IxFI", "IxFl"];

export function readFaiss(file: Buffer): VoiceIndex {
  const broken = () => new VoiceFileError("That .index is damaged or cut short");
  let at = 0;
  const take = (n: number) => {
    if (!Number.isSafeInteger(n) || n < 0 || at + n > file.length) throw broken();
    at += n;
    return file.subarray(at - n, at);
  };
  const u32 = () => take(4).readUInt32LE();
  const u64 = () => Number(take(8).readBigUInt64LE());
  const tag = () => take(4).toString("latin1");
  const header = () => {
    const width = u32();
    const count = u64();
    take(17);
    const metric = u32();
    if (metric > 1) take(4);
    if (metric !== 1) throw new VoiceFileError("That .index measures distance in a way Runo does not support, use the one RVC made");
    return { width, count };
  };
  const cells = (width: number, count: number) => {
    if (u64() !== width * count) throw broken();
    return take(width * count * 4);
  };

  const kind = tag();
  if (kind !== "IwFl" && !flat.includes(kind)) throw new VoiceFileError("That .index is a kind Runo does not read, use the added_ .index RVC made");
  const { width, count } = header();
  if ((width !== 768 && width !== 256) || count > maxVectors) throw broken();
  if (!count) throw new VoiceFileError("That .index is empty. Use the one that starts with added_, not trained_");
  if (kind !== "IwFl") {
    const vectors = cells(width, count);
    const ids = Buffer.alloc(count * 8);
    for (let i = 0; i < count; i++) ids.writeUInt32LE(i, i * 8);
    return { width, count, lists: 0, probes: 1, centroids: null, offsets: null, vectors, ids };
  }
  const lists = u64();
  const probes = u64();
  if (!lists || lists > maxLists || !flat.includes(tag())) throw broken();
  const inner = header();
  if (inner.width !== width || inner.count !== lists) throw broken();
  const centroids = cells(width, lists);
  const direct = take(1)[0];
  take(u64() * 8);
  if (direct === 2) take(u64() * 16);
  if (tag() !== "ilar" || u64() !== lists || u64() !== width * 4) throw broken();
  const shape = tag();
  const written = u64();
  if (written > lists * 2) throw broken();
  const raw = Array.from({ length: written }, u64);
  const sizes = shape === "full" ? raw : new Array<number>(lists).fill(0);
  if (shape === "sprs") for (let i = 0; i + 1 < raw.length; i += 2) sizes[raw[i] as number] = raw[i + 1] as number;
  if ((shape !== "full" && shape !== "sprs") || sizes.length !== lists) throw broken();
  const offsets = Buffer.alloc((lists + 1) * 8);
  const vectors: Buffer[] = [];
  const ids: Buffer[] = [];
  let total = 0;
  sizes.forEach((size, i) => {
    vectors.push(take(size * width * 4));
    ids.push(take(size * 8));
    total += size;
    offsets.writeBigUInt64LE(BigInt(total), (i + 1) * 8);
  });
  if (total !== count) throw broken();
  return { width, count, lists, probes: Math.min(lists, Math.max(1, probes)), centroids, offsets, vectors: Buffer.concat(vectors), ids: Buffer.concat(ids) };
}
