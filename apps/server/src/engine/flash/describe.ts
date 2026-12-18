import { captionWriter, type CaptionProvider, type Settings, type Song } from "@runo/shared";
import { flashInstalled } from "../../setup/flash-manifest";
import type { FlashSupervisor } from "./supervisor";
import { flashSongTokens, songWords } from "./keep";

export type FlashDescription = { caption: string; bpm: number; keyscale: string; timesignature: string; language: string };

type DescribeJson = { metadata?: Record<string, string> };

export function flashCanDescribe(settings: Settings) {
  const installed = flashInstalled();
  return settings.flash.audiotok && installed.engine && installed.lm.length > 0 && installed.encoder && installed.audiotok;
}

export function styleWriter(settings: Settings, engineCanListen: boolean): CaptionProvider {
  const writer = captionWriter(settings);
  return writer === "engine" && !engineCanListen && flashCanDescribe(settings) ? "flash" : writer;
}

export async function flashDescribe(flash: FlashSupervisor, song: Song, say: (detail: string) => void, signal: AbortSignal): Promise<FlashDescription> {
  if (!flash.isReady()) await flash.start();
  if (!flash.isReady()) throw new Error(flash.status().message || "ACE Music Flash is not running");
  const props = await flash.client.props(signal);
  if (!props.audiotok || !props.encoder) throw new Error("Flash's audio tokenizer or song encoder is not loaded");
  const codes = await flashSongTokens(song, { client: flash.client, version: props.audiotok_version }, say, signal);
  say("Describing the sound with Flash");
  const id = await flash.client.describe(codes, song.lyrics.trim() ? songWords(song) : "", signal);
  const { status, error } = await flash.client.wait(id, { signal });
  if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : error || "Flash could not describe the song");
  const meta = (await flash.client.resultJson<DescribeJson>(id)).metadata ?? {};
  const bpm = Math.round(Number(meta.bpm) || 0);
  return {
    caption: (meta.description || meta.tags || meta.caption || "").replace(/\s+/g, " ").trim().slice(0, 2000),
    bpm: bpm > 0 && bpm <= 400 ? bpm : 0,
    keyscale: (meta.keyscale ?? "").trim().slice(0, 32),
    timesignature: (meta.timesignature ?? "").trim().slice(0, 8),
    language: (meta.language ?? "").trim().toLowerCase().slice(0, 8),
  };
}
