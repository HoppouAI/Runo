import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sepModels, type FlashReferencePart, type Song } from "@runo/shared";
import { paths } from "../../config";
import { songMp3Path } from "../../audio/files";
import { loudestStart, measureLoudness, toMp3, toWav48k } from "../../audio/ffmpeg";
import type { AceClient } from "../client";
import type { PipelineDeps } from "../pipeline";
import { missingSepModels } from "../separate";
import { TranscribeError } from "../yue2/abc";
import { sectionStart, type BarTime } from "../yue2/reference";
import { claimYue2, yue2Parallel } from "../yue2/run";

export type SoundReference = { tokens: number[]; vocalFree: boolean; start: number };

const cachePath = (songId: string, model: string) => resolve(paths.abcCache, `${songId}.sound.${model}.json`);

async function claimAce(deps: PipelineDeps) {
  if (deps.engine.isReady()) return;
  if (!yue2Parallel(deps) && deps.yue2.isRunning() && !deps.yue2.isBusy()) await deps.yue2.stop();
  await deps.engine.start();
  if (!deps.engine.isReady()) throw new Error(deps.engine.status().message || "The engine is not running");
}

async function withoutVocals(deps: PipelineDeps, wav: Buffer, signal: AbortSignal) {
  const split = async (client: AceClient) => {
    const id = await client.submitSeparate(wav, { steps: [{ model: sepModels.vocals, input: "mix", keep: { Vocals: "v", Instrumental: "inst" } }], outputs: [{ name: "instrumental", from: ["inst"] }], overlap: 2 });
    if ((await client.wait(id, { signal })) !== "done") throw new Error("The engine could not take the vocals out");
    const part = (await client.resultParts(id)).find((p) => p.name === "instrumental");
    if (!part) throw new Error("The engine did not return the instrumental");
    return Buffer.from(part.body);
  };
  return deps.engine.servers.use("stems", { sep: ["vocals"] }, split, async () => {
    if (missingSepModels(["vocals"]).length) throw new Error("The vocal separation model is not installed");
    await claimAce(deps);
    return split(deps.engine.client);
  });
}

async function clipStart(part: FlashReferencePart, source: Song, seconds: number, abc: string, measures: BarTime[]) {
  if (part === "start") return 0;
  if (part === "end") return source.duration - seconds;
  if (part === "middle") return (source.duration - seconds) / 2;
  if (part === "loudest") return loudestStart((await measureLoudness(songMp3Path(source.id))).shortTerm, seconds);
  return sectionStart(abc, measures, part) ?? source.duration * 0.25;
}

export async function soundReference(deps: PipelineDeps, jobId: string, source: Song, abc: string, measures: BarTime[], model: string, signal: AbortSignal): Promise<SoundReference> {
  const flash = deps.settings.get().flash;
  const split = flash.referenceVocals === false;
  const clipSeconds = flash.referenceSeconds ?? 40;
  const part = flash.referencePart ?? "chorus";
  const length = clipSeconds === 40 ? "" : clipSeconds ? `${clipSeconds}s.` : "full.";
  const file = cachePath(source.id, `${length}${clipSeconds && part !== "chorus" ? `${part}.` : ""}${split ? "" : "mix."}${model}`);
  if (existsSync(file)) {
    try {
      const saved = JSON.parse(await readFile(file, "utf8")) as SoundReference;
      if (Array.isArray(saved.tokens) && saved.tokens.length > 0) return saved;
    } catch {
      await rm(file, { force: true });
    }
  }
  const preparing = (detail: string) => deps.progress.stepTo(jobId, "analyze", detail, 0, 0, { activity: "Preparing cover" });
  preparing(split ? "Preparing the cover, taking the vocals out of the reference" : "Preparing the cover, cutting the reference");
  const latest = Math.max(0, source.duration - clipSeconds);
  const start = clipSeconds ? Math.min(Math.max(0, await clipStart(part, source, clipSeconds, abc, measures)), latest) : 0;
  const mix = await toWav48k(songMp3Path(source.id), clipSeconds ? `atrim=start=${start.toFixed(2)}:duration=${clipSeconds},asetpts=PTS-STARTPTS` : undefined);
  const band = !split
    ? null
    : await withoutVocals(deps, mix, signal).catch((err: unknown) => {
        if (signal.aborted) throw err;
        console.warn(`flash reference keeps its vocals: ${err instanceof Error ? err.message : String(err)}`);
        return null;
      });
  preparing("Preparing the cover, listening to the reference");
  await claimYue2(deps);
  const client = deps.yue2.client;
  const id = await client.submitTokenize(await toMp3(band ?? mix), model);
  const { status, error } = await client.wait(id, { signal });
  if (status !== "done") throw new TranscribeError(status === "cancelled" ? "Cancelled" : error || "The source could not be tokenized, check the YuE2 log");
  const { codes } = await client.resultJson<{ codes: number[] }>(id);
  if (!codes?.length) throw new TranscribeError("The source came back with no audio tokens");
  const reference = { tokens: codes, vocalFree: !!band, start };
  if (band || !split) {
    await mkdir(paths.abcCache, { recursive: true });
    await writeFile(file, JSON.stringify(reference));
  }
  return reference;
}
