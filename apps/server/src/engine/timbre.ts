import { voiceRefMaxSeconds, voiceRefMinPart, voiceRefSeconds, type VoiceRange } from "@opensuno/shared";
import { latentFrameBytes, latentHz } from "../audio/files";

export const timbreSeconds = voiceRefSeconds;
const segmentFrames = 10 * latentHz;
const targetFrames = timbreSeconds * latentHz;

export class VoiceRangeError extends Error {}

export function normalizeRanges(ranges: VoiceRange[], duration: number): VoiceRange[] {
  const clean = ranges
    .map((r) => ({ start: Math.max(0, Math.min(r.start, duration)), end: Math.max(0, Math.min(r.end, duration)) }))
    .filter((r) => r.end - r.start >= voiceRefMinPart)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  for (const [i, r] of clean.entries()) {
    const prev = clean[i - 1];
    if (prev && r.start < prev.end - 0.001) throw new VoiceRangeError("The picked parts overlap, move one of them");
    total += r.end - r.start;
  }
  if (total > voiceRefMaxSeconds + 0.01) throw new VoiceRangeError(`Pick at most ${voiceRefMaxSeconds} seconds in total`);
  return clean;
}

export function buildTimbreReference(latent: Buffer, ranges: VoiceRange[] = []): Buffer {
  let frames = Math.floor(latent.length / latentFrameBytes);
  if (frames < 1) throw new Error("The source song has no usable latent");
  let src = latent.subarray(0, frames * latentFrameBytes);
  if (ranges.length > 0) {
    const parts = ranges.map((r) => {
      const from = Math.min(frames, Math.max(0, Math.floor(r.start * latentHz)));
      const to = Math.min(frames, Math.max(from, Math.ceil(r.end * latentHz)));
      return src.subarray(from * latentFrameBytes, to * latentFrameBytes);
    });
    const out = Buffer.concat(parts);
    if (out.length >= latentFrameBytes) return out;
  }
  if (frames < targetFrames) {
    const repeats = Math.ceil(targetFrames / frames);
    src = Buffer.concat(Array.from({ length: repeats }, () => src));
    frames *= repeats;
  }
  const slice = (start: number) => src.subarray(start * latentFrameBytes, (start + segmentFrames) * latentFrameBytes);
  const third = Math.floor(frames / 3);
  return Buffer.concat([slice(0), slice(third), slice(Math.max(frames - segmentFrames, 0))]);
}
