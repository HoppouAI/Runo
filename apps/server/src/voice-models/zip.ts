import { inflateRawSync } from "node:zlib";
import { VoiceFileError } from "./pickle";

type Entry = { name: string; packed: number; stored: number; size: number; at: number };

const maxEntries = 5000;
const maxInflated = 600 * 1024 * 1024;

export function zipEntries(zip: Buffer): Entry[] {
  const from = Math.max(0, zip.length - 66000);
  const end = zip.subarray(from).lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || from + end + 22 > zip.length) throw new VoiceFileError("That file is damaged or cut short, upload it again");
  const tail = from + end;
  const count = zip.readUInt16LE(tail + 10);
  let at = zip.readUInt32LE(tail + 16);
  if (count > maxEntries) throw new VoiceFileError("That file has too many parts to be a voice");
  return Array.from({ length: count }, () => {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) throw new VoiceFileError("That file is damaged");
    const nameLength = zip.readUInt16LE(at + 28);
    const entry = { packed: zip.readUInt16LE(at + 10), stored: zip.readUInt32LE(at + 20), size: zip.readUInt32LE(at + 24), at: zip.readUInt32LE(at + 42), name: zip.toString("utf8", at + 46, at + 46 + nameLength) };
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    return entry;
  });
}

export function zipBody(zip: Buffer, entry: Entry): Buffer {
  if (entry.at + 30 > zip.length) throw new VoiceFileError("That file is damaged");
  const start = entry.at + 30 + zip.readUInt16LE(entry.at + 26) + zip.readUInt16LE(entry.at + 28);
  if (start + entry.stored > zip.length) throw new VoiceFileError("That file is cut short, upload it again");
  const raw = zip.subarray(start, start + entry.stored);
  if (entry.packed === 0) return raw;
  if (entry.packed !== 8 || entry.size > maxInflated) throw new VoiceFileError("That file is packed in a way Runo does not read, unpack it first");
  try {
    return inflateRawSync(raw, { maxOutputLength: maxInflated });
  } catch {
    throw new VoiceFileError("That .zip is damaged, download it again");
  }
}

export function voiceInZip(zip: Buffer) {
  const entries = zipEntries(zip).filter((e) => e.size > 0 && !e.name.startsWith("__MACOSX/"));
  const named = (pattern: RegExp, skip: RegExp) => entries.filter((e) => pattern.test(e.name) && !skip.test(e.name.slice(e.name.lastIndexOf("/") + 1))).sort((a, b) => b.size - a.size)[0];
  const voice = named(/\.pth$/i, /^[GD]_/);
  if (!voice) throw new VoiceFileError("There is no voice in that .zip, it needs a .pth");
  const index = named(/\.index$/i, /^trained_/);
  return { voice: zipBody(zip, voice), index: index ? zipBody(zip, index) : null, name: voice.name.slice(voice.name.lastIndexOf("/") + 1) };
}
