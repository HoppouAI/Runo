import { AceRequest, clipSeed, coverV3TakeLength, stemLabels, type AceRequestInput, type ProgressPhase, type CreateRequest, type Job, type QueueLane, type QueueSnapshot, type Song, type User } from "@runo/shared";
import { currentUser, runAs } from "../auth/scope";
import type { EventBus } from "../events";
import type { SongsRepo } from "../db/repos/songs";
import type { JobsRepo } from "../db/repos/jobs";
import type { SettingsRepo } from "../db/repos/settings";
import type { Assist } from "../assist/assist";
import type { EngineSupervisor } from "./supervisor";
import type { Yue2Supervisor } from "./yue2/supervisor";
import type { FlashSupervisor } from "./flash/supervisor";
import { runFlash } from "./flash/run";
import { UnreachableError, type AudioParts } from "./client";
import { synthBatch, synthOne } from "./synth";
import type { TrackResult } from "./multipart";
import type { ProgressTracker } from "./progress";
import { planWorkload, type QueueEta } from "./queue-eta";
import { latentDuration, writeSongFiles } from "../audio/files";
import { toMp3 } from "../audio/ffmpeg";
import { bestSongAudio } from "../audio/wav";
import type { SeparationPlan } from "./separate";
import { titleFrom, type Plan } from "./mapping";
import { runYue2, yue2Parallel } from "./yue2/run";
import { SeparationJob, type SeparationHelpers } from "./separation-job";
import { SideLane } from "./side-lane";
import { decodeElsewhere, decodeTrack } from "./remote-decode";
import { layerOverSource, sourcePrep } from "./transform";
import { ComposerResult, sourceCodes } from "./remix";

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
  flash: FlashSupervisor;
  events: EventBus;
  songs: SongsRepo;
  jobs: JobsRepo;
  progress: ProgressTracker;
  settings: SettingsRepo;
  assist: Assist;
  eta: QueueEta;
  release: () => Promise<void>;
};

export class Pipeline {
  onFailed: (label: string, message: string) => void = () => undefined;
  private queue: QueuedJob[] = [];
  private turn = 0;
  private lastServed = new Map<string, number>();
  imports: () => QueueLane = () => ({ running: null, waiting: [] });
  private running: { id: string; abort: AbortController; item: QueuedJob; startedAt: number } | null = null;
  private side: SideLane;
  private yue2Lane: SideLane;
  private yue2Tasks: Promise<void> = Promise.resolve();
  private tasks: (() => Promise<void>)[] = [];
  private taskBusy = false;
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
    this.side = new SideLane({
      run: (item, signal) => new SeparationJob(this.helpers()).run(item, signal).then(() => this.deps.eta.record(this.workload(item), this.progress.durations(item.job.id), item.seconds ?? 0)),
      done: (item) => this.progress.end(item.job.id),
      fail: (item, cancelled, message) => this.finish(item, cancelled ? "cancelled" : "failed", message),
      as: (item, fn) => this.as(item, fn),
      changed: () => this.emitQueue(),
      workload: (item) => this.workload(item),
      eta: deps.eta,
    });
    this.yue2Lane = new SideLane({
      run: (item, signal) => this.runYue2Job(item, signal).then(() => this.deps.eta.record(this.workload(item), this.progress.durations(item.job.id), item.seconds ?? 0)),
      done: (item) => this.progress.end(item.job.id),
      fail: (item, cancelled, message) => this.finish(item, cancelled ? "cancelled" : "failed", message),
      as: (item, fn) => this.as(item, fn),
      changed: () => this.emitQueue(),
      workload: (item) => this.workload(item),
      eta: deps.eta,
    });
  }

  private async runYue2Job(item: QueuedJob, signal: AbortSignal) {
    this.progress.isolate(item.job.id);
    await this.deps.release().catch(() => undefined);
    this.deps.yue2.setBusy(true);
    try {
      this.stage(item, "synth");
      await runYue2(this.deps, item, signal, (songId, status, error) => this.setSongStatus(songId, status, error));
      const job = this.jobs.setStage(item.job.id, "done");
      if (job) this.events.emit({ type: "job", job });
    } finally {
      this.deps.yue2.setBusy(false);
    }
  }

  enqueue(item: QueuedJob) {
    item.owner ??= currentUser() ?? undefined;
    if (item.owner) this.events.own(item.job.id, item.owner.id);
    if (item.separation && this.engine.offload.usable("stems", { sep: item.separation.plan.models })) {
      this.side.push(item);
      return;
    }
    if (item.plan.engine === "yue2" && yue2Parallel(this.deps)) {
      this.yue2Lane.push(item);
      return;
    }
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
      offload: this.side.snapshot(),
      yue2: this.yue2Lane.snapshot(),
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
    return this.side.cancel(jobId) || this.yue2Lane.cancel(jobId);
  }

  isBusy() {
    return this.running !== null || this.queue.length > 0 || this.taskBusy || this.yue2Lane.active();
  }

  exclusive<T>(fn: (deps: PipelineDeps) => Promise<T>): Promise<T> {
    if (yue2Parallel(this.deps)) {
      const run = async () => {
        await this.deps.release().catch(() => undefined);
        this.deps.yue2.setBusy(true);
        try {
          return await fn(this.deps);
        } finally {
          this.deps.yue2.setBusy(false);
        }
      };
      const result = this.yue2Tasks.then(run);
      this.yue2Tasks = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    }
    return new Promise<T>((resolve, reject) => {
      this.tasks.push(() => fn(this.deps).then(resolve, reject));
      void this.pump();
    });
  }

  private as<T>(item: QueuedJob, fn: () => T): T {
    return item.owner ? runAs(item.owner, fn) : fn();
  }

  private async pump() {
    if (this.running || this.taskBusy) return;
    const task = this.tasks.shift();
    if (task) {
      this.taskBusy = true;
      this.deps.yue2.setBusy(true);
      try {
        await this.deps.release().catch(() => undefined);
        await task();
      } finally {
        this.deps.yue2.setBusy(false);
        this.taskBusy = false;
        void this.pump();
      }
      return;
    }
    const item = this.order()[0];
    if (!item) return;
    this.queue.splice(this.queue.indexOf(item), 1);
    this.lastServed.set(item.owner?.id ?? "", this.turn++);
    await this.as(item, () => this.process(item));
  }

  private helpers(): SeparationHelpers {
    return { engine: this.engine, songs: this.songs, events: this.events, jobs: this.jobs, progress: this.progress, settings: this.deps.settings, stage: (item, stage) => this.stage(item, stage), setSongStatus: (id, status, error) => this.setSongStatus(id, status, error), ensureEngine: () => this.ensureEngine() };
  }

  private async ensureEngine() {
    if (this.engine.isReady()) return;
    if (!yue2Parallel(this.deps) && this.deps.yue2.isRunning() && !this.deps.yue2.isBusy()) await this.deps.yue2.stop();
    if (!yue2Parallel(this.deps) && this.deps.flash.isRunning() && !this.deps.flash.isBusy()) await this.deps.flash.stop();
    await this.engine.start();
    if (!this.engine.isReady()) throw new Error(this.engine.status().message || "The engine is not running");
  }

  private async process(item: QueuedJob) {
    const abort = new AbortController();
    this.running = { id: item.job.id, abort, item, startedAt: Date.now() };
    this.emitQueue();
    await this.deps.release();
    const away = this.away(item);
    const owner = away ? null : item.plan.engine === "yue2" ? this.deps.yue2 : item.plan.engine === "flash" ? this.deps.flash : this.engine;
    owner?.setBusy(true);
    let tail: Promise<void> | undefined;
    try {
      if (item.plan.engine === "yue2" || item.plan.engine === "flash") {
        this.stage(item, "synth");
        const setStatus = (songId: string, status: Song["status"], error?: string) => this.setSongStatus(songId, status, error);
        if (item.plan.engine === "flash") await runFlash(this.deps, item, abort.signal, setStatus, away);
        else await runYue2(this.deps, item, abort.signal, setStatus);
        const job = this.jobs.setStage(item.job.id, "done");
        if (job) this.events.emit({ type: "job", job });
      } else if (item.separation) await new SeparationJob(this.helpers()).run(item, abort.signal);
      else tail = (await this.runAce(item, abort.signal, away)).tail;
      const record = () => this.deps.eta.record(this.workload(item), this.progress.durations(item.job.id), item.seconds ?? 0);
      if (tail) tail = tail.then(record);
      else record();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.finish(item, abort.signal.aborted ? "cancelled" : "failed", abort.signal.aborted ? "Cancelled" : message);
    } finally {
      owner?.setBusy(false);
      if (tail) void tail.finally(() => this.progress.end(item.job.id));
      else this.progress.end(item.job.id);
      this.running = null;
      this.emitQueue();
      void this.pump();
    }
  }

  private away(item: QueuedJob) {
    const { plan } = item;
    if (item.separation || plan.engine === "yue2") return false;
    if (plan.engine === "flash") return this.engine.offload.usable("generate", { flash: true });
    const base = plan.base;
    const need = { dit: String(base.synth_model ?? ""), lm: plan.needsLm || plan.remix ? String(base.lm_model ?? "") : undefined, vae: base.vae_model || undefined, adapter: base.adapter || undefined };
    return !!need.dit && this.engine.offload.usable("generate", need);
  }

  private async runAce(item: QueuedJob, signal: AbortSignal, away: boolean) {
    if (!away) return this.run(item, signal, false);
    try {
      return await this.run(item, signal, true);
    } catch (err) {
      if (signal.aborted || !(err instanceof UnreachableError)) throw err;
      console.warn("the offload server went away mid song, making it here instead");
      void this.engine.offload.check();
      this.engine.setBusy(true);
      try {
        return await this.run(item, signal, false);
      } finally {
        this.engine.setBusy(false);
      }
    }
  }

  private async run(item: QueuedJob, signal: AbortSignal, away: boolean) {
    const { plan, songIds } = item;
    const jobId = item.job.id;
    this.progress.begin(item.job, plan.needsLm ? ["compose", "render", "decode", "save"] : ["encode", "render", "decode", "save"], songIds.length, away ? "Sending it to the offload server" : this.engine.isReady() ? "" : "Starting the engine", true);
    if (!away) {
      if (!yue2Parallel(this.deps) && this.deps.yue2.isRunning() && !this.deps.yue2.isBusy()) await this.deps.yue2.stop();
      if (!yue2Parallel(this.deps) && this.deps.flash.isRunning() && !this.deps.flash.isBusy()) await this.deps.flash.stop();
      if (!this.engine.isReady()) {
        await this.engine.start();
        if (!this.engine.isReady()) throw new Error(this.engine.status().message || "The engine is not running");
      }
    }
    const client = away ? this.engine.offload.client : this.engine.client;
    let requests: AceRequestInput[] = [];
    let lmBase = plan.base;
    if (plan.remix && !lmBase.lm_source_codes) {
      const codes = await sourceCodes(client, item.parts?.srcLatents, lmBase.lm_model, signal, (s) => this.progress.engine(jobId, s), () => this.progress.phase(jobId, "compose", "Reading the source song"));
      lmBase = { ...lmBase, lm_source_codes: codes };
    }
    if (plan.needsLm) {
      this.stage(item, "lm");
      const fixed = Number(plan.base.seed ?? -1);
      for (const songId of songIds) this.setSongStatus(songId, "planning");
      let longest = 0;
      while (requests.length < songIds.length) {
        const start = requests.length;
        const want = songIds.length - start;
        this.progress.clip(jobId, start + 1, want > 1 ? `Composing ${want} clips at once` : undefined);
        const id = await client.submitLm({ ...lmBase, seed: fixed >= 0 ? clipSeed(fixed, start) : -1, lm_batch_size: want });
        const status = await client.wait(id, { signal, onProgress: (s) => this.progress.engine(jobId, s) });
        if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "The composer failed, check the engine logs");
        const filled = await client.resultJson<unknown[]>(id);
        if (!filled.length) throw new Error("The composer returned nothing, check the engine logs");
        for (const raw of filled.slice(0, want)) {
          const i = requests.length;
          const parsed = ComposerResult.parse(raw);
          const req = fixed >= 0 ? { ...parsed, seed: clipSeed(fixed, i) } : parsed;
          requests.push(req);
          this.applyMetadata(songIds[i] as string, req, plan);
          longest = Math.max(longest, req.duration);
        }
        if (longest > 0 && item.seconds !== longest) {
          item.seconds = longest;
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
    let parts = plan.remix && item.parts ? { ...item.parts, srcLatents: undefined } : item.parts;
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
    const finish = (i: number, request: AceRequestInput, track: TrackResult | undefined, seed: number | undefined) => {
      const songId = songIds[i] as string;
      if (!track) return this.setSongStatus(songId, "failed", "The engine did not return a track");
      this.setSongStatus(songId, "finishing");
      saves.push((plan.taskType === "lego" && sourceId ? bestSongAudio(this.engine, this.songs.get(sourceId), sourceId).then((base) => layerOverSource(client, songId, base, track, signal)) : decodeTrack(this.engine, () => this.ensureEngine(), track, request, signal, (label, s) => this.progress.side(jobId, songId, label, s))).then((t) => this.saveClip(songId, t, request, seed ?? -1, plan)).catch((err: unknown) => this.setSongStatus(songId, "failed", err instanceof Error ? err.message : String(err))));
    };
    try {
      let rendered = 0;
      const plain = !parts || Object.values(parts).every((v) => !v);
      if (songIds.length > 1 && plain && !plan.tracks && plan.taskType !== "lego" && this.deps.settings.server().ditBatch && (away || this.engine.isRemote() || this.engine.features().lmBatch)) {
        const seeded = requests.map((r) => (Number(r.seed ?? -1) >= 0 ? r : { ...r, seed: Math.floor(Math.random() * 2 ** 31) }));
        const detail = `Rendering ${songIds.length} clips at once`;
        for (const songId of songIds) this.setSongStatus(songId, "generating");
        this.progress.clip(jobId, 1, detail);
        this.progress.phase(jobId, "render", detail);
        const tracks = await synthBatch(client, this.progress, jobId, seeded as AceRequestInput[], signal);
        if (tracks) {
          seeded.forEach((r, i) => finish(i, r as AceRequestInput, tracks[i], Number(r.seed)));
          rendered = songIds.length;
        }
      }
      for (const [i, songId] of songIds.entries()) {
        if (i < rendered) continue;
        const request = requests[i] as AceRequestInput;
        this.setSongStatus(songId, "generating");
        if (songIds.length > 1) {
          const detail = labels?.[i] ?? (plan.needsLm ? "Preparing the sound model" : "Reading the source audio");
          this.progress.clip(jobId, i + 1, detail, songId);
          this.progress.phase(jobId, plan.needsLm ? "render" : "encode", detail);
        }
        this.progress.takeSeeds();
        const decodeHere = i === songIds.length - 1 && this.queue.length === 0;
        const [track, engineSeeds] = await synthOne(client, this.progress, jobId,!away && !decodeHere && decodeElsewhere(this.engine, plan, request) ? { ...request, skip_decode: true } : request, parts, signal);
        finish(i, request, track, engineSeeds.at(-1) ?? this.progress.takeSeeds().at(-1));
      }
    } catch (err) {
      await Promise.allSettled(saves);
      throw err;
    }
    if (saves.length) {
      this.stage(item, "post");
      this.progress.phase(jobId, "save", songIds.length > 1 ? "Saving the songs" : "Saving the song");
    }
    const tail = Promise.allSettled(saves).then(() => {
      const job = this.jobs.setStage(item.job.id, "done");
      if (job) this.events.emit({ type: "job", job });
    });
    return { tail };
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
      this.events.toast("error", message, item.job.label ? `${item.job.label} failed` : "A song failed");
      this.onFailed(item.job.label, message);
    }
  }
}
