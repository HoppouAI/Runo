import { randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { abcSeconds, checkAbc, clipSeed, type ProgressPhase, type Song, type Yue2JobStatus, type Yue2RequestInput } from "@runo/shared";
import { toFlac, toMp3, wavDuration, writeFlac } from "../../audio/ffmpeg";
import { currentUserId } from "../../auth/scope";
import { songMasterPath, songYue2LatentPath, writeSongFiles } from "../../audio/files";
import type { PipelineDeps, QueuedJob } from "../pipeline";
import type { Yue2Progress, Yue2Tracks } from "./client";
import { transcribeSong } from "./abc";
import { fitLyrics, planCover, setTempo, styleTempo, sungLines } from "./arrange";
import { abcMetadata } from "./mapping";
import { encodeAceLatent } from "./latent";
import { titleFrom, type PlanExtras } from "../plan";

const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

type Stage = { phase: ProgressPhase; activity: string; detail: (p: Yue2Progress) => string; step?: (p: Yue2Progress) => [number, number] };
type Guess = { abc: string; seconds: number };
type SetStatus = (songId: string, status: Song["status"], error?: string) => void;
type Saved = { songId: string; wav: Buffer };

const tokRate = (p: Yue2Progress) => (p.rate > 0 ? `, ${Math.round(p.rate)} tok/s` : "");
const timeLeft = (p: Yue2Progress) => (p.eta !== undefined && p.eta >= 1 ? `, about ${formatClock(p.eta)} left` : "");

const synthStages: Record<string, Stage> = {
  "": { phase: "compose", activity: "Loading the model", detail: () => "Loading the model" },
  load: { phase: "compose", activity: "Loading the model", detail: () => "Loading the model" },
  abc: { phase: "compose", activity: "Writing the score", detail: (p) => `Writing the score, ${p.done} tokens${tokRate(p)}`, step: (p) => [p.done, 0] },
  semantic: { phase: "compose", activity: "Composing", detail: (p) => `Composing the performance, ${formatClock(p.done / 25)} of music so far${tokRate(p)}`, step: (p) => [p.done, 0] },
  synthesize: { phase: "render", activity: "Rendering", detail: (p) => `Rendering audio, step ${p.done} of ${p.total}${timeLeft(p)}`, step: (p) => [p.done, p.total] },
  decode: { phase: "decode", activity: "Decoding", detail: (p) => (p.total > 1 ? `Decoding audio, tile ${p.done} of ${p.total}` : "Decoding audio"), step: (p) => [p.done, p.total] },
  encode: { phase: "decode", activity: "Encoding", detail: () => "Encoding audio" },
};

const tokensPerSecond = 25;

function rateText(p: Yue2Progress) {
  if (p.rate <= 0) return "";
  if (p.unit === "tokens") return `${Math.round(p.rate)} tok/s`;
  if (p.unit === "steps") return p.rate >= 1 ? `${p.rate.toFixed(1)} steps/s` : `${(1 / p.rate).toFixed(1)}s per step`;
  return "";
}

function expectedTokens(job: Yue2JobStatus, guess: Guess) {
  const seconds = abcSeconds(job.abc || guess.abc) ?? guess.seconds;
  return seconds > 0 ? Math.round(seconds * tokensPerSecond) : 0;
}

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
  const fit = plan.extras?.lyric_fit !== "written";
  const arrange = cover && !!source && !request.abc && plan.extras?.cover_arrangement === "rearranged";
  if (cover && source && !request.abc) {
    for (const songId of songIds) setSongStatus(songId, "planning");
    deps.progress.phase(jobId, "analyze", "Transcribing the melody");
    const mode = request.cot === "full" ? "full" : "melody";
    const transcription = await transcribeSong(client, source.id, { mode, signal, onProgress: (p) => deps.progress.phase(jobId, "analyze", transcribeDetail[p.stage] ?? "Transcribing the melody") });
    const tempo = arrange ? null : styleTempo(request.style ?? "");
    request.abc = tempo ? setTempo(transcription.abc, tempo) : transcription.abc;
  } else if (cover) deps.progress.phase(jobId, "analyze", "Using your edited score");
  const sung = cover && !!request.abc && sungLines(request.lyrics ?? "");
  if (sung && fit) request.lyrics = fitLyrics(request.abc ?? "", request.lyrics ?? "");
  const fixedSeed = typeof request.seed === "number" ? request.seed : null;
  const bitrate = deps.settings.get().mp3Bitrate;
  const saves: Promise<Saved | null>[] = [];
  for (const [i, songId] of songIds.entries()) {
    const seed = fixedSeed !== null ? clipSeed(fixedSeed, i) : randomInt(1, 2 ** 31 - 1);
    setSongStatus(songId, "generating");
    deps.progress.clip(jobId, i + 1, songIds.length > 1 ? `Composing clip ${i + 1} of ${songIds.length}` : "Loading the model");
    const clip = arrange && sung ? await arrangeCover(deps, jobId, request, seed, signal, fit) : request;
    if (clip !== request) deps.progress.clip(jobId, i + 1, songIds.length > 1 ? `Composing clip ${i + 1} of ${songIds.length}` : "Composing");
    const id = await client.submitSynth({ ...clip, seed });
    const guess: Guess = { abc: clip.abc ?? "", seconds: cover && source ? source.duration : 0 };
    const feed = request.stream ? streamFeed(deps, songId, id) : null;
    const { status, error } = await client.wait(id, {
      signal,
      onProgress: (p, job) => {
        applyStage(deps, jobId, p, job, guess, i + 1, songIds.length);
        feed?.pull(job.stream?.chunks ?? 0);
      },
    });
    await feed?.close(status === "done");
    if (status !== "done") {
      await Promise.all(saves);
      throw new Error(status === "cancelled" ? "Cancelled" : error || "YuE2 could not render the song, check its log");
    }
    const tracks = await client.resultTracks(id);
    setSongStatus(songId, "finishing");
    saves.push(saveClip(deps, songId, { ...clip, seed }, tracks, bitrate, setSongStatus, plan.extras ?? {}));
  }
  deps.progress.phase(jobId, "save", songIds.length > 1 ? "Encoding the last song" : "Encoding the song");
  const saved = (await Promise.all(saves)).filter((s): s is Saved => s !== null);
  if (saved.length === 0) return;
  deps.progress.phase(jobId, "save", "Preparing the songs for remixing");
  await encodeAceLatent(deps, saved, signal);
}

async function arrangeCover(deps: PipelineDeps, jobId: string, request: Yue2RequestInput, seed: number, signal: AbortSignal, fit: boolean): Promise<Yue2RequestInput> {
  const client = deps.yue2.client;
  const detail = "Arranging the cover for your style";
  deps.progress.phase(jobId, "compose", detail);
  const id = await client.submitPlan({ style: request.style, lyrics: request.lyrics, cot: request.cot, seed, model: request.model });
  const { status } = await client.wait(id, { signal, onProgress: (p) => deps.progress.phase(jobId, "compose", p.done > 0 ? `${detail}, ${p.done} tokens` : detail) });
  if (status === "cancelled") throw new Error("Cancelled");
  if (status !== "done") return request;
  try {
    const arranged = planCover(request.abc ?? "", request.lyrics ?? "", (await client.resultPlan(id)).plan.abc);
    if (!arranged || checkAbc(arranged.abc).issues.length > 0) return request;
    const tempo = styleTempo(request.style ?? "");
    return { ...request, abc: tempo ? setTempo(arranged.abc, tempo) : arranged.abc, lyrics: fit ? arranged.lyrics : request.lyrics };
  } catch {
    return request;
  }
}

function streamFeed(deps: PipelineDeps, songId: string, engineJob: string) {
  const { streams, client } = deps.yue2;
  streams.start(songId, currentUserId());
  let fetched = 0;
  let seconds = 0;
  let chain = Promise.resolve();
  const pull = (chunks: number) => {
    chain = chain
      .then(async () => {
        while (fetched < chunks) {
          const wav = await client.chunk(engineJob, fetched);
          const flac = await toFlac(wav);
          fetched += 1;
          seconds += wavDuration(wav);
          const stream = streams.add(songId, flac, Math.round(seconds * 100) / 100);
          if (stream) deps.events.emit({ type: "songStream", stream });
        }
      })
      .catch(() => undefined);
  };
  return {
    pull,
    async close(done: boolean) {
      if (!done) {
        await chain;
        streams.drop(songId);
        return;
      }
      const job = await client.status(engineJob).catch(() => null);
      pull(job?.stream?.chunks ?? 0);
      await chain;
      const stream = streams.finish(songId);
      if (stream) deps.events.emit({ type: "songStream", stream });
    },
  };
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

function applyStage(deps: PipelineDeps, jobId: string, p: Yue2Progress, job: Yue2JobStatus, guess: Guess, clip: number, clips: number) {
  const stage = synthStages[p.stage] ?? synthStages[""];
  if (!stage) return;
  const prefix = clips > 1 ? `Clip ${clip} of ${clips}: ` : "";
  const ready = job.stream && job.stream.seconds > 0 ? `, ${formatClock(job.stream.seconds)} ready to play` : "";
  const detail = `${prefix}${stage.detail(p)}${ready}`;
  let [step, total] = stage.step ? stage.step(p) : [0, 0];
  let approx = false;
  if (p.stage === "semantic") {
    const expected = expectedTokens(job, guess);
    if (expected > step) {
      total = expected;
      approx = true;
    }
  }
  deps.progress.stepTo(jobId, stage.phase, detail, step, total, { activity: stage.activity, rate: rateText(p), approx });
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
