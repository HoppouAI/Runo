import { randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { ProgressPhase, Song, Yue2RequestInput } from "@opensuno/shared";
import { toMp3, wavDuration } from "../../audio/ffmpeg";
import { songYue2LatentPath, writeSongFiles } from "../../audio/files";
import type { PipelineDeps, QueuedJob } from "../pipeline";
import type { Yue2Progress } from "./client";
import { transcribeSong } from "./abc";
import { abcMetadata } from "./mapping";
import { encodeAceLatent } from "./latent";
import { titleFrom } from "../plan";

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type Stage = { phase: ProgressPhase; detail: (p: Yue2Progress) => string; step?: (p: Yue2Progress) => [number, number] };

const synthStages: Record<string, Stage> = {
  "": { phase: "compose", detail: () => "Loading the model" },
  abc: { phase: "compose", detail: (p) => `Writing the score, ${p.done} notes so far` },
  semantic: { phase: "compose", detail: (p) => `Composing the performance, ${formatClock(p.done / 25)} of music so far` },
  synthesize: { phase: "render", detail: (p) => `Rendering audio, step ${p.done} of ${p.total}`, step: (p) => [p.done, p.total] },
  decode: { phase: "decode", detail: (p) => (p.total > 1 ? `Decoding audio, tile ${p.done} of ${p.total}` : "Decoding audio"), step: (p) => [p.done, p.total] },
};

const transcribeDetail: Record<string, string> = {
  "": "Loading the transcriber",
  audio: "Reading the source audio",
  encoding: "Listening to the source",
  decoding: "Writing down the melody",
  window_complete: "Writing down the melody",
};

export async function runYue2(deps: PipelineDeps, item: QueuedJob, signal: AbortSignal, setSongStatus: (songId: string, status: Song["status"], error?: string) => void) {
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
  if (cover && source) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    deps.progress.phase(jobId, "analyze", "Transcribing the melody");
    const transcription = await transcribeSong(client, source.id, { signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the melody") });
    request.abc = transcription.abc;
  }
  const fixedSeed = typeof request.seed === "number" ? request.seed : null;
  const rendered: { songId: string; wav: Buffer; latent: Buffer | null; stored: Yue2RequestInput; duration: number; meta: ReturnType<typeof abcMetadata> }[] = [];
  for (const [i, songId] of songIds.entries()) {
    const seed = fixedSeed !== null ? fixedSeed + i : randomInt(1, 2 ** 31 - 1);
    setSongStatus(songId, "generating");
    deps.progress.clip(jobId, i + 1, songIds.length > 1 ? `Composing clip ${i + 1} of ${songIds.length}` : "Loading the model");
    const id = await client.submitSynth({ ...request, seed });
    const { status, error } = await client.wait(id, { signal, onProgress: (p) => applyStage(deps, jobId, p, i + 1, songIds.length) });
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : error || "YuE2 could not render the song, check its log");
    const tracks = await client.resultTracks(id);
    const abc = tracks.result.request.abc || tracks.result.plan.abc || request.abc || "";
    const stored: Yue2RequestInput = { ...request, seed, abc, model: tracks.result.request.model || request.model };
    const duration = tracks.result.audio_seconds || wavDuration(tracks.audio);
    rendered.push({ songId, wav: tracks.audio, latent: tracks.latent, stored, duration, meta: abcMetadata(abc) });
    setSongStatus(songId, "finishing");
  }
  deps.progress.phase(jobId, "save", songIds.length > 1 ? "Encoding the songs" : "Encoding the song");
  const bitrate = deps.settings.get().mp3Bitrate;
  const mp3s = await Promise.all(rendered.map((r) => toMp3(r.wav, bitrate)));
  for (const [i, r] of rendered.entries()) {
    const mp3 = mp3s[i];
    if (!mp3) continue;
    await writeSongFiles(r.songId, mp3, null);
    if (r.latent) await writeFile(songYue2LatentPath(r.songId), r.latent);
    const song = deps.songs.update(r.songId, {
      status: "done",
      error: "",
      duration: Math.round(r.duration * 100) / 100,
      bpm: r.meta.bpm,
      keyscale: r.meta.keyscale,
      timesignature: r.meta.timesignature,
      seed: r.stored.seed ?? -1,
      hasLatent: false,
      requestJson: JSON.stringify(r.stored),
    });
    if (song) deps.events.emit({ type: "song", song });
  }
  for (const songId of songIds) {
    const missing = !rendered.some((r) => r.songId === songId);
    if (missing) setSongStatus(songId, "failed", "YuE2 returned no audio for this clip");
  }
  deps.progress.phase(jobId, "save", "Preparing the songs for remixing");
  await encodeAceLatent(deps, rendered.map((r) => ({ songId: r.songId, wav: r.wav })), signal);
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

async function claimYue2(deps: PipelineDeps) {
  const ace = deps.engine;
  if (deps.settings.get().keepLoaded && ace.isRunning() && !ace.isBusy()) await ace.stop();
  if (!deps.yue2.isReady()) {
    await deps.yue2.start();
    if (!deps.yue2.isReady()) throw new Error(deps.yue2.status().message || "YuE2 is not running");
  }
}

async function writeLyrics(deps: PipelineDeps, item: QueuedJob, request: Yue2RequestInput, setSongStatus: (songId: string, status: Song["status"]) => void) {
  const jobId = item.job.id;
  for (const songId of item.songIds) setSongStatus(songId, "planning");
  deps.progress.phase(jobId, "compose", "Writing the lyrics");
  const settings = deps.settings.get();
  const result = await deps.assist.lyrics({ prompt: item.plan.caption, styles: "", language: settings.vocalLanguage });
  request.lyrics = result.lyrics;
  if (result.styles) request.style = result.styles;
  const title = item.plan.title || result.title || titleFrom(result.lyrics, request.style ?? "", "");
  for (const [i, songId] of item.songIds.entries()) {
    const current = deps.songs.get(songId);
    const song = deps.songs.update(songId, { lyrics: result.lyrics, caption: request.style ?? current?.caption ?? "", title: title || current?.title || `Untitled ${i + 1}` });
    if (song) deps.events.emit({ type: "song", song });
  }
}
