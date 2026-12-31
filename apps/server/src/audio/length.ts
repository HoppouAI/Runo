import { open } from "node:fs/promises";
import { toMonoPcm } from "./ffmpeg";

const headBytes = 4096;
const decodeRate = 48000;
const mpegRates: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function flacSeconds(head: Buffer) {
  if (head.length < 26 || ((head[4] as number) & 0x7f) !== 0) return null;
  const rate = head.readUIntBE(18, 3) >> 4;
  const samples = ((head[21] as number) & 0x0f) * 2 ** 32 + head.readUInt32BE(22);
  return rate > 0 && samples > 0 ? samples / rate : null;
}

function mp3Seconds(head: Buffer) {
  if (head.length < 4 || head[0] !== 0xff || ((head[1] as number) & 0xe0) !== 0xe0) return null;
  const version = ((head[1] as number) >> 3) & 3;
  const rate = mpegRates[version]?.[((head[2] as number) >> 2) & 3];
  const mono = (head[3] as number) >> 6 === 3;
  const at = 4 + (version === 3 ? (mono ? 17 : 32) : mono ? 9 : 17);
  if (!rate || head.length < at + 160 || !["Info", "Xing"].includes(head.toString("latin1", at, at + 4))) return null;
  const flags = head.readUInt32BE(at + 4);
  if (!(flags & 1)) return null;
  const frames = head.readUInt32BE(at + 8);
  const encoder = at + 12 + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
  const trim = /^(LAME|Lav)/.test(head.toString("latin1", encoder, encoder + 4)) ? head.readUIntBE(encoder + 21, 3) : 0;
  const samples = frames * (version === 3 ? 1152 : 576) - (trim >> 12) - (trim & 0xfff);
  return samples > 0 ? samples / rate : null;
}

async function writtenSeconds(path: string): Promise<number | null> {
  const file = await open(path, "r");
  try {
    const read = async (from: number) => {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(headBytes), 0, headBytes, from);
      return buffer.subarray(0, bytesRead);
    };
    const head = await read(0);
    if (head.toString("latin1", 0, 4) === "fLaC") return flacSeconds(head);
    if (head.length < 10 || head.toString("latin1", 0, 3) !== "ID3") return mp3Seconds(head);
    const size = [6, 7, 8, 9].reduce((sum, i) => sum * 128 + ((head[i] as number) & 0x7f), 0);
    return mp3Seconds(await read(10 + size));
  } finally {
    await file.close();
  }
}

export const exactSeconds = async (path: string) => (await writtenSeconds(path)) ?? (await toMonoPcm(path, decodeRate)).length / 2 / decodeRate;
