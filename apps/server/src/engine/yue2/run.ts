import { randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { clipSeed, type ProgressPhase, type Song, type Yue2RequestInput } from "@opensuno/shared";
import { toMp3, wavDuration, writeFlac } from "../../audio/ffmpeg";
import { songMasterPath, songYue2LatentPath, writeSongFiles } from "../../audio/files";
import type { PipelineDeps, QueuedJob } from "../pipeline";
import type { Yue2Progress, Yue2Tracks } from "./client";
import { transcribeSong } from "./abc";
import { abcMetadata } from "./mapping";
import { encodeAceLatent } from "./latent";
import { titleFrom, type PlanExtras } from "../plan";

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type Stage = { phase: ProgressPhase; detail: (p: Yue2Progress) => string; step?: (p: Yue2Progress) => [number, number] };
type SetStatus = (songId: string, status: Song["status"], error?: string) => void;
type Saved = { songId: string; wav: Buffer };

// older yue2-server builds send no rate or eta, the text just drops those parts
const tokRate = (p: Yue2Progress) => (p.rate > 0 ? `, ${Math.round(p.rate)} tok/s` : "");
const timeLeft = (p: Yue2Progress) => (p.eta !== undefined && p.eta >= 1 ? `, about ${formatClock(p.eta)} left` : "");

const synthStages: Record<string, Stage> = {
  "": { phase: "compose", detail: () => "Loading the model" },
  load: { phase: "compose", detail: () => "Loading the model" },
  abc: { phase: "compose", detail: (p) => `Writing the score, ${p.done} tokens${tokRate(p)}` },
  semantic: { phase: "compose", detail: (p) => `Composing the performance, ${formatClock(p.done / 25)} of music so far${tokRate(p)}` },
  synthesize: { phase: "render", detail: (p) => `Rendering audio, step ${p.done} of ${p.total}${timeLeft(p)}`, step: (p) => [p.done, p.total] },
  decode: { phase: "decode", detail: (p) => (p.total > 1 ? `Decoding audio, tile ${p.done} of ${p.total}` : "Decoding audio"), step: (p) => [p.done, p.total] },
  encode: { phase: "decode", detail: () => "Encoding audio" },
};

export const transcribeDetail: Record<string, string> = {
  "": "Loading the transcriber",
  audio: "Reading the source audio",
  encoding: "Listening to the source",
  decoding: "Writing down the melody",
  window_complete: "Writing down the melody",
};

export async function runYue2(deps: PipelineDeps, item: QueuedJob, signal: AbortSignal, setSongStatus: SetStatus) {
  const { plan, songIds } = item;
  const request = plan.yue2 as Yue2RequestInput;
  const jobId = item.job.id;
  const cover = plan.kind === "cover";
  const source = item.request.audio?.source.songId ? deps.songs.get(item.request.audio.source.songId) : null;
  const steps: ProgressPhase[] = cover ? ["analyze", "compose", "render", "decode", "save"] : ["compose", "render", "decode", "save"];
  deps.progress.begin(item.job, steps, songIds.length, deps.yue2.isReady() ? "" : "Starting YuE2");
  if (plan.needsLyrics) await writeLyrics(deps, item, request, setSongStatus);
  await claimYue2(deps);
  const client = deps.yue2.client;
  if (cover && source && !request.abc) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    deps.progress.phase(jobId, "analyze", "Transcribing the melody");
    const mode = request.cot === "full" ? "full" : "melody";
    const transcription = await transcribeSong(client, source.id, { mode, signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the melody") });
    request.abc = transcription.abc;
  } else if (cover) deps.progress.phase(jobId, "analyze", "Using your edited score");
  const fixedSeed = typeof request.seed === "number" ? request.seed : null;
  const bitrate = deps.settings.get().mp3Bitrate;
  const saves: Promise<Saved | null>[] = [];
  for (const [i, songId] of songIds.entries()) {
    const seed = fixedSeed !== null ? clipSeed(fixedSeed, i) : randomInt(1, 2 ** 31 - 1);
    setSongStatus(songId, "generating");
    deps.progress.clip(jobId, i + 1, songIds.length > 1 ? `Composing clip ${i + 1} of ${songIds.length}` : "Loading the model");
    const id = await client.submitSynth({ ...request, seed });
    const { status, error } = await client.wait(id, { signal, onProgress: (p) => applyStage(deps, jobId, p, i + 1, songIds.length) });
    if (status !== "done") {
      await Promise.all(saves);
      throw new Error(status === "cancelled" ? "Cancelled" : error || "YuE2 could not render the song, check its log");
    }
    const tracks = await client.resultTracks(id);
    setSongStatus(songId, "finishing");
    saves.push(saveClip(deps, songId, { ...request, seed }, tracks, bitrate, setSongStatus, plan.extras ?? {}));
  }
  deps.progress.phase(jobId, "save", songIds.length > 1 ? "Encoding the last song" : "Encoding the song");
  const saved = (await Promise.all(saves)).filter((s): s is Saved => s !== null);
  if (saved.length === 0) return;
  deps.progress.phase(jobId, "save", "Preparing the songs for remixing");
  await encodeAceLatent(deps, saved, signal);
}

async function saveClip(deps: PipelineDeps, songId: string, request: Yue2RequestInput, tracks: Yue2Tracks, bitrate: number, setSongStatus: SetStatus, extras: PlanExtras): Promise<Saved | null> {
  try {
    const abc = tracks.result.request.abc || tracks.result.plan.abc || request.abc || "";
    const stored: Yue2RequestInput = { ...request, abc, model: tracks.result.request.model || request.model };
    const duration = tracks.result.audio_seconds || wavDuration(tracks.audio);
    const meta = abcMetadata(abc);
    const mp3 = await toMp3(tracks.audio, bitrate);
    await writeSongFiles(songId, mp3, null);
    await writeFlac(tracks.audio, songMasterPath(songId));
    if (tracks.latent) await writeFile(songYue2LatentPath(songId), tracks.latent);
    const song = deps.songs.update(songId, {
      status: "done",
      error: "",
      duration: Math.round(duration * 100) / 100,
      bpm: meta.bpm,
      keyscale: meta.keyscale,
      timesignature: meta.timesignature,
      seed: stored.seed ?? -1,
      hasLatent: false,
      requestJson: JSON.stringify({ ...stored, ...extras }),
    });
    if (song) deps.events.emit({ type: "song", song });
    return { songId, wav: tracks.audio };
  } catch (err) {
    setSongStatus(songId, "failed", err instanceof Error ? err.message : "Could not save the song");
    return null;
  }
}

function applyStage(deps: PipelineDeps, jobId: string, p: Yue2Progress, clip: number, clips: number) {
  const stage = synthStages[p.stage] ?? synthStages[""];
  if (!stage) return;
  const prefix = clips > 1 ? `Clip ${clip} of ${clips}: ` : "";
  const detail = `${prefix}${stage.detail(p)}`;
  if (stage.step) {
    const [step, total] = stage.step(p);
    deps.progress.stepTo(jobId, stage.phase, detail, step, total);
  } else deps.progress.phase(jobId, stage.phase, detail);
}

export async function claimYue2(deps: PipelineDeps) {
  const ace = deps.engine;
  if (deps.settings.get().modelMemory !== "unload" && ace.isRunning() && !ace.isBusy()) await ace.stop();
  if (!deps.yue2.isReady()) {
    await deps.yue2.start();
    if (!deps.yue2.isReady()) throw new Error(deps.yue2.status().message || "YuE2 is not running");
  }
}

async function writeLyrics(deps: PipelineDeps, item: QueuedJob, request: Yue2RequestInput, setSongStatus: SetStatus) {
  const jobId = item.job.id;
  for (const songId of item.songIds) setSongStatus(songId, "planning");
  deps.progress.phase(jobId, "compose", "Writing the lyrics");
  const settings = deps.settings.get();
  const result = await deps.assist.lyrics({ prompt: item.plan.caption, styles: "", language: settings.vocalLanguage, current: "" });
  request.lyrics = result.lyrics;
  if (result.styles) request.style = result.styles;
  const title = item.plan.title || result.title || titleFrom(result.lyrics, request.style ?? "", "");
  for (const [i, songId] of item.songIds.entries()) {
    const current = deps.songs.get(songId);
    const song = deps.songs.update(songId, { lyrics: result.lyrics, caption: request.style ?? current?.caption ?? "", title: title || current?.title || `Untitled ${i + 1}` });
    if (song) deps.events.emit({ type: "song", song });
  }
}
