import type { AceClient, WaitOptions } from "./client";
import type { SourceTransform } from "./plan";
import { songMp3Path } from "../audio/files";
import { toWav48k } from "../audio/ffmpeg";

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

export async function transformSourceLatent(client: AceClient, sourceId: string, transform: SourceTransform, signal: AbortSignal, onProgress?: WaitOptions["onProgress"]) {
  const wav = await toWav48k(songMp3Path(sourceId), transformFilter(transform));
  const id = await client.submitVae({ audio: wav });
  const status = await client.wait(id, { signal, onProgress });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The engine could not encode the changed source audio");
  const { body } = await client.resultRaw(id);
  return body;
}
