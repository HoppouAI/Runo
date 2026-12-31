import type { AceClient, WaitOptions } from "./client";
import type { TrackResult } from "./multipart";
import type { JoinCut, Plan, SampleCut, SourceTransform } from "./plan";
import { songMasterPath, songSourcePath } from "../audio/files";
import { joinToWav48k, layerOverWav48k, toWav48k, writeFlac } from "../audio/ffmpeg";
import { planSeparation, sepEngineRequest } from "./separate";

const rate = 48000;

export function transformFilter({ pitch, tempo }: SourceTransform) {
  const pitchFactor = Math.pow(2, pitch / 12);
  const chain: string[] = [];
  if (pitch !== 0) chain.push(`asetrate=${Math.round(rate * pitchFactor)}`, `aresample=${rate}`);
  let speed = tempo / pitchFactor;
  while (speed < 0.5) {
    chain.push("atempo=0.5");
    speed /= 0.5;
  }
  while (speed > 2) {
    chain.push("atempo=2");
    speed /= 2;
  }
  if (Math.abs(speed - 1) > 0.0005) chain.push(`atempo=${speed.toFixed(4)}`);
  return chain.join(",");
}

export function sampleFilter({ start, end }: SampleCut) {
  const slice = end - start;
  const edge = Math.min(0.003, slice / 4);
  return [`atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)}`, "asetpts=PTS-STARTPTS", `aresample=${rate}`, `afade=t=in:d=${edge}`, `afade=t=out:st=${(slice - edge).toFixed(3)}:d=${edge}`].join(",");
}

function dataOffset(wav: Buffer) {
  let at = 12;
  while (at + 8 <= wav.length) {
    const size = wav.readUInt32LE(at + 4);
    if (wav.toString("ascii", at, at + 4) === "data") return at + 8;
    at += 8 + size + (size & 1);
  }
  return 44;
}

function wavHeader(bytes: number) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0, "ascii");
  h.writeUInt32LE(36 + bytes, 4);
  h.write("WAVEfmt ", 8, "ascii");
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36, "ascii");
  h.writeUInt32LE(bytes, 40);
  return h;
}

export function layoutSample(wav: Buffer, cut: SampleCut) {
  const pcm = wav.subarray(dataOffset(wav));
  const slice = pcm.subarray(0, pcm.length - (pcm.length % 4));
  if (!slice.length) throw new Error("The sample came out empty, pick another part of the song");
  const out = Buffer.alloc(Math.round(cut.length * rate) * 4);
  if (cut.loop) for (let at = 0; at < out.length; at += slice.length) slice.copy(out, at, 0, Math.min(slice.length, out.length - at));
  else slice.copy(out, 0, 0, Math.min(slice.length, out.length));
  return Buffer.concat([wavHeader(out.length), out]);
}

export async function transformSourceLatent(client: AceClient, sourceId: string, transform: SourceTransform, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  return encodeSource(client, sourceId, transformFilter(transform), signal, onProgress);
}

export async function sampleSourceLatent(client: AceClient, sourceId: string, cut: SampleCut, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  return encodeWav(client, layoutSample(await toWav48k(songSourcePath(sourceId), sampleFilter(cut)), cut), signal, onProgress);
}

export async function joinSourceLatent(client: AceClient, join: JoinCut, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  return encodeWav(client, await joinToWav48k(songSourcePath(join.first), songSourcePath(join.second), join.bridge), signal, onProgress);
}

export function sourcePrep(client: AceClient, plan: Plan, encodedId: string | null | undefined, sourceId: string | null | undefined, signal: AbortSignal, onProgress: WaitOptions["onProgress"]): [string, () => Promise<Buffer>] | null {
  const { transform, sample, join, vocalsOnly } = plan;
  if (transform && encodedId) return ["Changing the key and tempo of the source", () => transformSourceLatent(client, encodedId, transform, signal, onProgress)];
  if (sample && sourceId) return ["Cutting the sample", () => sampleSourceLatent(client, sourceId, sample, signal, onProgress)];
  if (join) return ["Joining the songs", () => joinSourceLatent(client, join, signal, onProgress)];
  if (vocalsOnly && sourceId) return ["Pulling the vocals out of the song", () => vocalsSourceLatent(client, sourceId, signal, onProgress)];
  return null;
}

async function encodeSource(client: AceClient, sourceId: string, filter: string, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  return encodeWav(client, await toWav48k(songSourcePath(sourceId), filter), signal, onProgress);
}

async function encodeWav(client: AceClient, wav: Buffer, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  const id = await client.submitVae({ audio: wav });
  const status = await client.wait(id, { signal, onProgress });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The engine could not encode the changed source audio");
  const { body } = await client.resultRaw(id);
  return body;
}

async function vocalsSourceLatent(client: AceClient, sourceId: string, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  const plan = planSeparation({ mode: "split", target: "vocals", parts: [], dry: false, remove: "reverb", separator: "uvr", size: "small" });
  const id = await client.submitSeparate(await toWav48k(songSourcePath(sourceId)), sepEngineRequest(plan));
  const status = await client.wait(id, { signal, onProgress });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The engine could not pull the vocals out of the song");
  const vocals = (await client.resultParts(id)).find((p) => p.name === "vocals");
  if (!vocals) throw new Error("The engine did not return the vocals");
  return encodeWav(client, Buffer.from(vocals.body), signal, onProgress);
}

export async function layerOverSource(client: AceClient, songId: string, basePath: string, track: TrackResult, signal: AbortSignal): Promise<TrackResult> {
  const wav = await layerOverWav48k(basePath, track.audio);
  await writeFlac(wav, songMasterPath(songId));
  const vae = await client.submitVae({ audio: wav });
  const latent = (await client.wait(vae, { signal })) === "done" ? (await client.resultRaw(vae)).body : null;
  return { audio: wav, audioType: "audio/wav", latent };
}
