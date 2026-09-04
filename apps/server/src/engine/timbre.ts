import { latentFrameBytes, latentHz } from "../audio/files";

export const timbreSeconds = 30;
const segmentFrames = 10 * latentHz;
const targetFrames = timbreSeconds * latentHz;

export function buildTimbreReference(latent: Buffer): Buffer {
  let frames = Math.floor(latent.length / latentFrameBytes);
  if (frames < 1) throw new Error("The source song has no usable latent");
  let src = latent.subarray(0, frames * latentFrameBytes);
  if (frames < targetFrames) {
    const repeats = Math.ceil(targetFrames / frames);
    src = Buffer.concat(Array.from({ length: repeats }, () => src));
    frames *= repeats;
  }
  const slice = (start: number) => src.subarray(start * latentFrameBytes, (start + segmentFrames) * latentFrameBytes);
  const third = Math.floor(frames / 3);
  return Buffer.concat([slice(0), slice(third), slice(Math.max(frames - segmentFrames, 0))]);
}
