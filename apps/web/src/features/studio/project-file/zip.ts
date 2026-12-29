const broken = () => new Error("That project file is damaged");
const text = new TextDecoder();

type Entry = { offset: number; packed: number; size: number; method: number };

export type ZipFile = { has: (name: string) => boolean; read: (name: string, limit?: number) => Promise<Blob> };

const viewOf = async (blob: Blob, from: number, to: number) => new DataView(await blob.slice(from, to).arrayBuffer());

async function inflate(data: Blob, size: number) {
  const reader = data.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > size) {
      await reader.cancel();
      throw broken();
    }
    pieces.push(value);
  }
  return new Blob(pieces);
}

export async function openZip(file: Blob): Promise<ZipFile> {
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = await viewOf(file, tailStart, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw broken();
  const count = tail.getUint16(end + 10, true);
  const start = tail.getUint32(end + 16, true);
  const index = await viewOf(file, start, start + tail.getUint32(end + 12, true));
  const entries = new Map<string, Entry>();
  for (let i = 0, at = 0; i < count; i++) {
    if (at + 46 > index.byteLength || index.getUint32(at, true) !== 0x02014b50) throw broken();
    const nameSize = index.getUint16(at + 28, true);
    if (at + 46 + nameSize > index.byteLength) throw broken();
    const name = text.decode(new Uint8Array(index.buffer, at + 46, nameSize));
    entries.set(name, { offset: index.getUint32(at + 42, true), packed: index.getUint32(at + 20, true), size: index.getUint32(at + 24, true), method: index.getUint16(at + 10, true) });
    at += 46 + nameSize + index.getUint16(at + 30, true) + index.getUint16(at + 32, true);
  }
  return {
    has: (name) => entries.has(name),
    read: async (name, limit = Infinity) => {
      const entry = entries.get(name);
      if (!entry || entry.size > limit) throw broken();
      const head = await viewOf(file, entry.offset, entry.offset + 30);
      if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw broken();
      const from = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const data = file.slice(from, from + entry.packed);
      const whole = entry.method === 0 ? data : entry.method === 8 ? await inflate(data, entry.size).catch(() => null) : null;
      if (!whole || whole.size !== entry.size) throw broken();
      return whole;
    },
  };
}
