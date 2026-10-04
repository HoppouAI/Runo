import { mashupLimits, type MashupPart } from "@opensuno/shared";
import { latentFrameBytes, latentHz } from "../audio/files";

const channels = latentFrameBytes / 4;
const codeFrames = latentHz / 5;

const snap = (seconds: number) => Math.round((seconds * latentHz) / codeFrames) * codeFrames;

function cut(latent: Buffer, part: MashupPart) {
  const frames = Math.floor(latent.length / latentFrameBytes);
  const start = Math.min(frames, snap(part.start));
  const end = Math.min(frames, snap(part.end));
  return new Float32Array(new Uint8Array(latent.subarray(start * latentFrameBytes, end * latentFrameBytes)).buffer);
}

export function spliceMashup(parts: { part: MashupPart; latent: Buffer }[]) {
  const pieces = parts.map(({ part, latent }) => cut(latent, part));
  const blend = snap(mashupLimits.blend);
  const out = new Float32Array(pieces.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  pieces.forEach((piece, i) => {
    const len = piece.length / channels;
    const overlap = i ? Math.min(blend, Math.floor(len / 2), at) : 0;
    at -= overlap;
    for (let f = 0; f < len; f++) {
      const w = f < overlap ? (f + 1) / (overlap + 1) : 1;
      for (let c = 0; c < channels; c++) {
        const o = (at + f) * channels + c;
        const v = piece[f * channels + c] as number;
        out[o] = f < overlap ? (out[o] as number) * (1 - w) + v * w : v;
      }
    }
    at += len;
  });
  return Buffer.from(out.buffer, 0, at * channels * 4);
}
