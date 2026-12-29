import { open } from "node:fs/promises";
import type { StudioFontSound } from "@runo/shared";

const known = new Map<string, StudioFontSound[]>();
const compressed = 0x10;
const mostChunks = 1000;

export async function soundFontSounds(path: string): Promise<StudioFontSound[]> {
  const hit = known.get(path);
  if (hit) return hit;
  const file = await open(path);
  try {
    const { size } = await file.stat();
    const read = async (at: number, length: number) => {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, at);
      if (bytesRead < length) throw new Error("That SoundFont is damaged");
      return buffer;
    };
    const name = (bytes: Buffer, at: number) => bytes.toString("latin1", at, at + 4);
    const head = size < 12 ? null : await read(0, 12);
    if (!head || name(head, 0) !== "RIFF" || name(head, 8) !== "sfbk") throw new Error("That is not a SoundFont file");
    const chunks = new Map<string, { at: number; size: number }>();
    for (let at = 12, seen = 0; at + 8 <= size; ) {
      if (++seen > mostChunks) throw new Error("That SoundFont is damaged");
      const chunk = await read(at, 8);
      const id = name(chunk, 0);
      const length = chunk.readUInt32LE(4);
      if (id === "LIST") {
        at += 12;
        continue;
      }
      chunks.set(id, { at: at + 8, size: Math.min(length, size - at - 8) });
      at += 8 + length + (length % 2);
    }
    const [phdr, shdr] = [chunks.get("phdr"), chunks.get("shdr")];
    if (!phdr || !shdr || !chunks.has("smpl") || phdr.size < 76 || phdr.size > 8_000_000 || shdr.size > 50_000_000) throw new Error("That SoundFont is damaged");
    const samples = await read(shdr.at, shdr.size);
    for (let at = 0; at + 46 <= samples.length; at += 46) if (samples.readUInt16LE(at + 44) & compressed) throw new Error("Compressed SoundFonts (sf3) do not work here, use the sf2 version");
    const list = await read(phdr.at, phdr.size);
    const sounds: StudioFontSound[] = [];
    for (let at = 0; at + 76 <= list.length; at += 38) {
      const label = list.toString("latin1", at, at + 20).split("\0")[0]?.trim();
      sounds.push({ program: list.readUInt16LE(at + 20), bank: list.readUInt16LE(at + 22), name: label || `Sound ${sounds.length + 1}` });
    }
    sounds.sort((a, b) => a.bank - b.bank || a.program - b.program);
    known.set(path, sounds);
    return sounds;
  } finally {
    await file.close();
  }
}

export const forgetSoundFont = (path: string) => known.delete(path);
