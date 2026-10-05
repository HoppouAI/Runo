import { AceRequest, clipSeed, coverV3TakeLength, stemLabels, type AceRequestInput, type ProgressPhase, type CreateRequest, type Job, type QueueLane, type QueueSnapshot, type Song, type User } from "@opensuno/shared";
import { currentUser, runAs } from "../auth/scope";
import type { EventBus } from "../events";
import type { SongsRepo } from "../db/repos/songs";
import type { JobsRepo } from "../db/repos/jobs";
import type { SettingsRepo } from "../db/repos/settings";
import type { Assist } from "../assist/assist";
import type { EngineSupervisor } from "./supervisor";
import type { Yue2Supervisor } from "./yue2/supervisor";
import type { AudioParts } from "./client";
import type { TrackResult } from "./multipart";
import type { ProgressTracker } from "./progress";
import { planWorkload, type QueueEta } from "./queue-eta";
import { latentDuration, songMasterPath, writeSongFiles } from "../audio/files";
import { toMp3, toWav48k, wavDuration, writeFlac } from "../audio/ffmpeg";
import { bestSongAudio } from "../audio/wav";
import { sepEngineRequest, type SeparationPlan } from "./separate";
import { titleFrom, type Plan } from "./mapping";
import { runYue2 } from "./yue2/run";
import { layerOverSource, sourcePrep } from "./transform";

export type QueuedJob = {
  job: Job;
  plan: Plan;
  request: CreateRequest;
  songIds: string[];
  parts: AudioParts | null;
  owner?: User;
  sourceSeconds?: number;
  seconds?: number;
  separation?: { plan: SeparationPlan; sourceId: string };
};

export type PipelineDeps = {
  engine: EngineSupervisor;
  yue2: Yue2Supervisor;
  events: EventBus;
  songs: SongsRepo;
  jobs: JobsRepo;
  progress: ProgressTracker;
  settings: SettingsRepo;
  assist: Assist;
  eta: QueueEta;
  release: () => Promise<void>;
};

const silentPeak = 0.03;

export class Pipeline {
  onFailed: (label: string, message: string) => void = () => undefined;
  private queue: QueuedJob[] = [];
  private turn = 0;
  private lastServed = new Map<string, number>();
  imports: () => QueueLane = () => ({ running: null, waiting: [] });
  private running: { id: string; abort: AbortController; item: QueuedJob; startedAt: number } | null = null;
  private engine: EngineSupervisor;
  private events: EventBus;
  private songs: SongsRepo;
  private jobs: JobsRepo;
  private progress: ProgressTracker;

  constructor(private deps: PipelineDeps) {
    this.engine = deps.engine;
    this.events = deps.events;
    this.songs = deps.songs;
    this.jobs = deps.jobs;
    this.progress = deps.progress;
  }

  enqueue(item: QueuedJob) {
    item.owner ??= currentUser() ?? undefined;
    if (item.owner) this.events.own(item.job.id, item.owner.id);
    this.queue.push(item);
    this.emitQueue();
    void this.pump();
  }

  private workload(item: QueuedJob) {
    const w = planWorkload(item.plan, { vae: this.deps.settings.server().vaeModel, lm: "", sourceSeconds: item.sourceSeconds ?? 0 });
    if (item.separation) return { ...w, phases: ["render", "encode", "save"] as ProgressPhase[], model: `separate|${item.separation.plan.models.join("+")}`, clips: 1, seconds: item.sourceSeconds ?? 0 };
    return item.seconds ? { ...w, seconds: item.seconds } : w;
  }

  snapshot(): QueueSnapshot {
    const r = this.running;
    const phases = r ? this.deps.eta.phases(this.workload(r.item)) : [];
    return {
      running: r ? { jobId: r.id, estimate: phases.reduce((t, p) => t + p.estimate, 0), elapsed: (Date.now() - r.startedAt) / 1000, phases } : null,
      waiting: this.order().map((q) => ({ jobId: q.job.id, estimate: this.deps.eta.estimate(this.workload(q)) })),
      imports: this.imports(),
    };
  }

  emitQueueNow() {
    this.emitQueue();
  }

  private order() {
    const served = new Map(this.lastServed);
    const left = [...this.queue];
    const out: QueuedJob[] = [];
    let turn = this.turn;
    while (left.length) {
      let best = 0;
      for (let i = 1; i < left.length; i++) {
        if ((served.get(left[i]?.owner?.id ?? "") ?? -1) < (served.get(left[best]?.owner?.id ?? "") ?? -1)) best = i;
      }
      const [next] = left.splice(best, 1) as [QueuedJob];
      served.set(next.owner?.id ?? "", turn++);
      out.push(next);
    }
    return out;
  }

  private emitQueue() {
    this.events.emit({ type: "queue", queue: this.snapshot() });
  }

  cancel(jobId: string) {
    const queued = this.queue.findIndex((q) => q.job.id === jobId);
    if (queued >= 0) {
      const [item] = this.queue.splice(queued, 1) as [QueuedJob];
      this.as(item, () => this.finish(item, "cancelled", "Cancelled before it started"));
      this.emitQueue();
      return true;
    }
    if (this.running?.id === jobId) {
      this.running.abort.abort();
      return true;
    }
    return false;
  }

  isBusy() {
    return this.running !== null || this.queue.length > 0;
  }

  private as<T>(item: QueuedJob, fn: () => T): T {
    return item.owner ? runAs(item.owner, fn) : fn();
  }

  private async pump() {
    if (this.running) return;
    const item = this.order()[0];
    if (!item) return;
    this.queue.splice(this.queue.indexOf(item), 1);
    this.lastServed.set(item.owner?.id ?? "", this.turn++);
    await this.as(item, () => this.process(item));
  }

  private async process(item: QueuedJob) {
    const abort = new AbortController();
    this.running = { id: item.job.id, abort, item, startedAt: Date.now() };
    this.emitQueue();
    await this.deps.release();
    const owner = item.plan.engine === "yue2" ? this.deps.yue2 : this.engine;
    owner.setBusy(true);
    try {
      if (item.plan.engine === "yue2") {
        this.stage(item, "synth");
        await runYue2(this.deps, item, abort.signal, (songId, status, error) => this.setSongStatus(songId, status, error));
        const job = this.jobs.setStage(item.job.id, "done");
        if (job) this.events.emit({ type: "job", job });
      } else if (item.separation) await this.runSeparation(item, abort.signal);
      else await this.run(item, abort.signal);
      this.deps.eta.record(this.workload(item), this.progress.durations(item.job.id), item.seconds ?? 0);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.finish(item, abort.signal.aborted ? "cancelled" : "failed", abort.signal.aborted ? "Cancelled" : message);
    } finally {
      owner.setBusy(false);
      this.progress.end(item.job.id);
      this.running = null;
      this.emitQueue();
      void this.pump();
    }
  }

  private async run(item: QueuedJob, signal: AbortSignal) {
    const { plan, songIds } = item;
    const jobId = item.job.id;
    this.progress.begin(item.job, plan.needsLm ? ["compose", "render", "decode", "save"] : ["encode", "render", "decode", "save"], songIds.length, this.engine.isReady() ? "" : "Starting the engine", true);
    if (this.deps.yue2.isRunning() && !this.deps.yue2.isBusy()) await this.deps.yue2.stop();
    if (!this.engine.isReady()) {
      await this.engine.start();
      if (!this.engine.isReady()) throw new Error(this.engine.status().message || "The engine is not running");
    }
    const client = this.engine.client;
    let requests: AceRequestInput[] = [];
    if (plan.needsLm) {
      this.stage(item, "lm");
      let first: AceRequest | null = null;
      for (const [i, songId] of songIds.entries()) {
        this.setSongStatus(songId, "planning");
        this.progress.clip(jobId, i + 1);
        const req: AceRequestInput = first
          ? { ...plan.base, caption: first.caption, lyrics: first.lyrics, bpm: first.bpm, keyscale: first.keyscale, timesignature: first.timesignature, vocal_language: first.vocal_language, duration: first.duration, seed: -1 }
          : { ...plan.base, seed: -1 };
        const id = await client.submitLm(req);
        const status = await client.wait(id, { signal, onProgress: (s) => this.progress.engine(jobId, s) });
        if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The composer failed, check the engine logs");
        const [filled] = await client.resultJson<unknown[]>(id);
        const parsed = AceRequest.parse(filled);
        if (i === 0) first = parsed;
        requests.push(parsed);
        this.applyMetadata(songId, parsed, plan);
        if (parsed.duration > 0 && item.seconds !== parsed.duration) {
          item.seconds = parsed.duration;
          this.emitQueue();
        }
      }
    } else if (plan.tracks) {
      requests = plan.tracks.map((track) => ({ ...plan.base, track }));
    } else {
      const base = Number(plan.base.seed ?? -1);
      requests = songIds.map((_, i) => ({ ...plan.base, seed: base >= 0 ? clipSeed(base, i) : -1 }));
      const spread = plan.lengthPick;
      if (spread) requests = requests.map((r) => ({ ...r, duration: coverV3TakeLength(spread, Number(r.seed ?? -1)) }));
    }
    this.stage(item, "synth");
    this.progress.phase(jobId, plan.needsLm ? "render" : "encode", plan.needsLm ? "Preparing the sound model" : "Reading the source audio");
    for (const songId of songIds) this.setSongStatus(songId, "queued");
    let parts = item.parts;
    const sourceId = item.request.audio?.source.songId;
    const prep = sourcePrep(client, plan, parts?.srcLatents ? sourceId : undefined, sourceId, signal, (s) => this.progress.engine(jobId, s));
    if (prep) {
      this.progress.phase(jobId, "encode", prep[0]);
      const srcLatents = await prep[1]();
      parts = { ...(parts ?? {}), srcLatents };
      const duration = latentDuration(srcLatents.length);
      requests = requests.map((r) => ({ ...r, duration, ...(plan.sample && r.task_type === "repaint" ? { repainting_end: duration } : {}) }));
      item.seconds = duration;
    }
    const labels = plan.tracks?.map((t) => `${plan.kind === "layer" ? "Adding" : "Extracting"} ${stemLabels[t].toLowerCase()}`);
    const saves: Promise<void>[] = [];
    try {
      for (const [i, songId] of songIds.entries()) {
        const request = requests[i] as AceRequestInput;
        this.setSongStatus(songId, "generating");
        if (songIds.length > 1) {
          const detail = labels?.[i] ?? (plan.needsLm ? "Preparing the sound model" : "Reading the source audio");
          this.progress.clip(jobId, i + 1, detail, songId);
          this.progress.phase(jobId, plan.needsLm ? "render" : "encode", detail);
        }
        this.progress.takeSeeds();
        const [track, engineSeeds] = await this.synthOne(jobId, request, parts, signal);
        const seed = engineSeeds.at(-1) ?? this.progress.takeSeeds().at(-1);
        if (!track) {
          this.setSongStatus(songId, "failed", "The engine did not return a track");
          continue;
        }
        this.setSongStatus(songId, "finishing");
        saves.push((plan.taskType === "lego" && sourceId ? bestSongAudio(this.engine, this.songs.get(sourceId), sourceId).then((base) => layerOverSource(client, songId, base, track, signal)) : Promise.resolve(track)).then((t) => this.saveClip(songId, t, request, seed ?? -1, plan)).catch((err: unknown) => this.setSongStatus(songId, "failed", err instanceof Error ? err.message : String(err))));
      }
    } finally {
      if (saves.length) {
        this.stage(item, "post");
        this.progress.phase(jobId, "save", songIds.length > 1 ? "Saving the songs" : "Saving the song");
      }
      await Promise.allSettled(saves);
    }
    const job = this.jobs.setStage(item.job.id, "done");
    if (job) this.events.emit({ type: "job", job });
  }

  private async runSeparation(item: QueuedJob, signal: AbortSignal) {
    const { plan, sourceId } = item.separation as NonNullable<QueuedJob["separation"]>;
    const { songIds } = item;
    const jobId = item.job.id;
    this.progress.begin(item.job, ["render", "encode", "save"], songIds.length, this.engine.isReady() ? "Reading the song" : "Starting the engine");
    if (this.deps.yue2.isRunning() && !this.deps.yue2.isBusy()) await this.deps.yue2.stop();
    if (!this.engine.isReady()) {
      await this.engine.start();
      if (!this.engine.isReady()) throw new Error(this.engine.status().message || "The engine is not running");
    }
    const client = this.engine.client;
    this.stage(item, "synth");
    for (const songId of songIds) this.setSongStatus(songId, "generating");
    const wav = await toWav48k(await bestSongAudio(this.engine, this.songs.get(sourceId), sourceId));
    const passes = plan.steps.length;
    const id = await client.submitSeparate(wav, sepEngineRequest(plan));
    const status = await client.wait(id, {
      signal,
      onProgress: (s) => {
        if (s.phase !== "separate") return this.progress.engine(jobId, s);
        const pass = Number(/^(\d+)\//.exec(s.detail ?? "")?.[1] ?? 1);
        const frac = s.total ? (s.step ?? 0) / s.total : 0;
        this.progress.stepTo(jobId, "render", passes > 1 ? `Separating the stems, pass ${pass} of ${passes}` : "Separating the stems", Math.round(((pass - 1 + frac) / passes) * 100), 100);
      },
    });
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "Stem separation failed, check the engine logs");
    const parts = await client.resultParts(id);
    const levels = JSON.parse(parts.find((p) => p.contentType.includes("json"))?.body.toString("utf8") ?? "{}") as { stems?: { name: string; peak: number }[] };
    const peaks = new Map((levels.stems ?? []).map((l) => [l.name, l.peak]));
    const kept: { songId: string; wav: Buffer; label: string }[] = [];
    for (const [i, out] of plan.outputs.entries()) {
      const songId = songIds[i];
      if (!songId) continue;
      const part = parts.find((p) => p.name === out.track);
      if (!part) this.setSongStatus(songId, "failed", "The engine did not return this stem");
      else if (plan.dropSilent && (peaks.get(out.track) ?? 1) < silentPeak) this.dropSong(songId);
      else kept.push({ songId, wav: Buffer.from(part.body), label: out.label });
    }
    const bitrate = this.deps.settings.get().mp3Bitrate;
    for (const [i, stem] of kept.entries()) {
      if (signal.aborted) throw new Error("Cancelled");
      this.setSongStatus(stem.songId, "finishing");
      this.progress.stepTo(jobId, "encode", `Saving ${stem.label.toLowerCase()}, ${i + 1} of ${kept.length}`, i, kept.length);
      const mp3 = await toMp3(stem.wav, bitrate);
      await writeFlac(stem.wav, songMasterPath(stem.songId));
      const vae = await client.submitVae({ audio: stem.wav });
      const latent = (await client.wait(vae, { signal })) === "done" ? (await client.resultRaw(vae)).body : null;
      await writeSongFiles(stem.songId, mp3, latent);
      const song = this.songs.update(stem.songId, { status: "done", error: "", duration: latent ? latentDuration(latent.length) : wavDuration(stem.wav), hasLatent: !!latent });
      if (song) this.events.emit({ type: "song", song });
    }
    this.progress.phase(jobId, "save", kept.length > 1 ? "Saving the stems" : "Saving the stem");
    const job = this.jobs.setStage(item.job.id, "done");
    if (job) this.events.emit({ type: "job", job });
  }

  private dropSong(songId: string) {
    this.songs.hardDelete(songId);
    this.events.emit({ type: "songRemoved", id: songId });
  }

  private async synthOne(jobId: string, request: AceRequestInput, parts: AudioParts | null, signal: AbortSignal): Promise<[TrackResult | undefined, number[]]> {
    const client = this.engine.client;
    const id = parts ? await client.submitSynth(request, parts) : await client.submitSynth(request);
    let seeds: number[] = [];
    const status = await client.wait(id, {
      signal,
      onProgress: (s) => {
        if (s.seeds?.length) seeds = s.seeds;
        this.progress.engine(jobId, s);
      },
    });
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The sound model failed, check the engine logs");
    const [track] = await client.resultTracks(id);
    return [track, seeds];
  }

  private async saveClip(songId: string, track: TrackResult, request: AceRequestInput, engineSeed: number, plan: Plan) {
    const bitrate = Number(plan.base.mp3_bitrate ?? 192);
    const audio = track.audioType.includes("wav") ? await toMp3(track.audio, bitrate) : track.audio;
    await writeSongFiles(songId, audio, track.latent);
    const requested = Number(request.seed ?? -1);
    const duration = track.latent ? latentDuration(track.latent.length) : Number(request.duration ?? 0);
    const song = this.songs.update(songId, {
      status: "done",
      error: "",
      duration,
      hasLatent: !!track.latent,
      seed: requested >= 0 ? requested : engineSeed,
      requestJson: JSON.stringify({ ...request, vae_model: request.vae_model || this.engine.vaeModel(), ...plan.extras }),
    });
    if (song) this.events.emit({ type: "song", song });
  }

  private applyMetadata(songId: string, filled: AceRequest, plan: Plan) {
    const current = this.songs.get(songId);
    const title = current && current.title !== "Untitled" ? current.title : titleFrom(filled.lyrics, filled.caption, "Untitled");
    const song = this.songs.update(songId, {
      title,
      caption: filled.caption || plan.caption,
      lyrics: filled.lyrics,
      bpm: filled.bpm || plan.meta?.bpm || 0,
      keyscale: filled.keyscale || plan.meta?.keyscale || "",
      timesignature: filled.timesignature || plan.meta?.timesignature || "",
      vocalLanguage: filled.vocal_language,
      duration: filled.duration,
      seed: filled.seed,
    });
    if (song) this.events.emit({ type: "song", song });
  }

  private setSongStatus(songId: string, status: Song["status"], error = "") {
    const song = this.songs.setStatus(songId, status, error);
    if (song) this.events.emit({ type: "song", song });
  }

  private stage(item: QueuedJob, stage: Job["stage"]) {
    const job = this.jobs.setStage(item.job.id, stage);
    if (job) this.events.emit({ type: "job", job });
  }

  private finish(item: QueuedJob, stage: "failed" | "cancelled", message: string) {
    for (const songId of item.songIds) {
      const song = this.songs.get(songId);
      if (song && song.status !== "done") this.setSongStatus(songId, stage, stage === "failed" ? message : "");
    }
    const job = this.jobs.setStage(item.job.id, stage, stage === "failed" ? message : "");
    if (job) this.events.emit({ type: "job", job });
    if (stage === "failed") {
      this.events.toast("error", message);
      this.onFailed(item.job.label, message);
    }
  }
}
