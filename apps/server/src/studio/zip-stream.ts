import { createReadStream } from "node:fs";
import { crc32 } from "node:zlib";

export type ZipPart = { name: string; size: number } & ({ path: string } | { data: Buffer });

export const maxZipBytes = 0xfffffffe;
const utf8Names = 0x0800;
const stored = 20;

const sizeOf = (part: ZipPart) => 76 + 2 * Buffer.byteLength(part.name) + part.size;
export const zipBytes = (parts: ZipPart[]) => parts.reduce((sum, p) => sum + sizeOf(p), 22);

function dosTime(at: Date) {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const day = ((Math.max(1980, at.getFullYear()) - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  return { time, day };
}

const read = (part: ZipPart): AsyncIterable<Buffer> | Iterable<Buffer> => ("data" in part ? [part.data] : createReadStream(part.path, { highWaterMark: 1024 * 1024 }));

export async function* zipStream(parts: ZipPart[], at = new Date()): AsyncGenerator<Buffer> {
  const { time, day } = dosTime(at);
  const index: Buffer[] = [];
  let offset = 0;
  for (const part of parts) {
    const name = Buffer.from(part.name);
    let crc = 0;
    let size = 0;
    for await (const piece of read(part)) {
      crc = crc32(piece, crc);
      size += piece.length;
    }
    if (size !== part.size) throw new Error(`${part.name} changed while it was being saved`);
    const facts = Buffer.alloc(26);
    facts.writeUInt16LE(stored, 0);
    facts.writeUInt16LE(utf8Names, 2);
    facts.writeUInt16LE(time, 6);
    facts.writeUInt16LE(day, 8);
    facts.writeUInt32LE(crc, 10);
    facts.writeUInt32LE(size, 14);
    facts.writeUInt32LE(size, 18);
    facts.writeUInt16LE(name.length, 22);
    yield Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), facts, name]);
    yield* read(part);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    index.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, stored, 0]), facts, place, name]));
    offset += 30 + name.length + size;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  yield list;
  yield end;
}
