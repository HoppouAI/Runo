import { AceRequest, clipSeed, coverV3TakeLength, emptyLane, stemLabels, type AceRequestInput, type ProgressPhase, type CreateRequest, type Job, type QueueLane, type QueueSnapshot, type Song, type User } from "@runo/shared";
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
import { encodeAceLatent } from "./yue2/latent";
import { serverDown, type AudioParts } from "./client";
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
import { Dispatch, fairOrder } from "./dispatch";
import type { RemoteServer } from "./servers";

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
  avoid?: Set<string>;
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
  imports: () => QueueLane = emptyLane;
  private dispatch: Dispatch;
  private side: SideLane;
  private yue2Lane: SideLane;
  private yue2Tasks: Promise<void> = Promise.resolve();
  private tasks: (() => Promise<void>)[] = [];
  private idle: (() => Promise<void>)[] = [];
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
    this.dispatch = new Dispatch(deps, (item) => this.workload(item));
    deps.flash.onSlots = () => this.pump();
    this.engine.servers.making = (id) => this.dispatch.making(id);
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
    if (item.separation && this.engine.servers.usable("stems", { sep: item.separation.plan.models })) {
      this.side.push(item);
      return;
    }
    if (item.plan.engine === "yue2" && yue2Parallel(this.deps)) {
      this.yue2Lane.push(item);
      return;
    }
    this.queue.push(item);
    this.emitQueue();
    this.pump();
  }

  serversChanged() {
    this.emitQueue();
    this.pump();
  }

  localMaking() {
    return this.dispatch.localRun() ? 1 : 0;
  }

  private workload(item: QueuedJob) {
    const w = planWorkload(item.plan, { vae: this.deps.settings.server().vaeModel, lm: "", sourceSeconds: item.sourceSeconds ?? 0 });
    if (item.separation) return { ...w, phases: ["render", "encode", "save"] as ProgressPhase[], model: `separate|${item.separation.plan.models.join("+")}`, clips: 1, seconds: item.sourceSeconds ?? 0 };
    return item.seconds ? { ...w, seconds: item.seconds } : w;
  }

  snapshot(): QueueSnapshot {
    const [running = null, ...also] = this.dispatch.running();
    const order = this.order();
    const waits = this.dispatch.waits(order);
    return {
      running,
      also,
      waiting: order.map((q, i) => ({ jobId: q.job.id, estimate: this.deps.eta.estimate(this.workload(q)), wait: waits[i] ?? 0 })),
      imports: this.imports(),
      side: this.side.snapshot(),
      yue2: this.yue2Lane.snapshot(),
    };
  }

  emitQueueNow() {
    this.emitQueue();
  }

  private order() {
    return fairOrder(this.queue, this.lastServed, this.turn);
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
    const run = this.dispatch.runs.get(jobId);
    if (run) {
      run.abort.abort();
      return true;
    }
    return this.side.cancel(jobId) || this.yue2Lane.cancel(jobId);
  }

  isBusy() {
    return this.dispatch.runs.size > 0 || this.queue.length > 0 || this.taskBusy || this.yue2Lane.active();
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
      this.pump();
    });
  }

  private as<T>(item: QueuedJob, fn: () => T): T {
    return item.owner ? runAs(item.owner, fn) : fn();
  }

  private localFree() {
    return !this.taskBusy && !this.dispatch.localRun();
  }

  private pump() {
    if (this.localFree()) {
      const task = this.tasks.shift();
      if (task) void this.runTask(task);
    }
    let head = true;
    for (const item of this.order()) {
      const join = head && !this.taskBusy && !this.tasks.length && this.dispatch.joins(item);
      const spot = this.dispatch.place(item, this.localFree() || join, join);
      head &&= !!spot;
      if (!spot) continue;
      this.queue.splice(this.queue.indexOf(item), 1);
      this.lastServed.set(item.owner?.id ?? "", this.turn++);
      void this.as(item, () => this.process(item, spot.server, spot.local));
    }
    if (this.localFree() && !this.tasks.length && !this.queue.length && this.idle.length) void this.runTask(this.idle.shift()!);
  }

  private async runTask(task: () => Promise<void>) {
    this.taskBusy = true;
    this.deps.yue2.setBusy(true);
    try {
      await this.deps.release().catch(() => undefined);
      await task();
    } finally {
      this.deps.yue2.setBusy(false);
      this.taskBusy = false;
      this.pump();
    }
  }

  private helpers(): SeparationHelpers {
    return { engine: this.engine, songs: this.songs, events: this.events, jobs: this.jobs, progress: this.progress, settings: this.deps.settings, stage: (item, stage) => this.stage(item, stage), setSongStatus: (id, status, error) => this.setSongStatus(id, status, error), ensureEngine: () => this.ensureEngine() };
  }

  private async ensureEngine() {
    if (this.engine.isReady()) return;
    await this.engine.start();
    if (!this.engine.isReady()) throw new Error(this.engine.status().message || "The engine is not running");
  }

  private async process(item: QueuedJob, server: RemoteServer | null, local: boolean) {
    const abort = new AbortController();
    const jobId = item.job.id;
    this.dispatch.runs.set(jobId, { id: jobId, abort, item, startedAt: Date.now(), server, local });
    const owner = server ? null : item.plan.engine === "yue2" ? this.deps.yue2 : item.plan.engine === "flash" ? this.deps.flash : this.engine;
    owner?.setBusy(true);
    if (server || item.plan.engine === "flash") this.progress.isolate(jobId);
    this.emitQueue();
    let tail: Promise<void> | undefined;
    let moved = false;
    try {
      if (local) await this.deps.release();
      if (item.plan.engine === "yue2" || item.plan.engine === "flash") {
        this.stage(item, "synth");
        const setStatus = (songId: string, status: Song["status"], error?: string) => this.setSongStatus(songId, status, error);
        const saved = item.plan.engine === "flash" ? await runFlash(this.deps, item, abort.signal, setStatus, server) : await runYue2(this.deps, item, abort.signal, setStatus).then(() => []);
        for (const one of saved) this.idle.push(() => this.as(item, () => encodeAceLatent(this.deps, [one], new AbortController().signal)));
        const job = this.jobs.setStage(jobId, "done");
        if (job) this.events.emit({ type: "job", job });
      } else if (item.separation) await new SeparationJob(this.helpers()).run(item, abort.signal);
      else tail = (await this.run(item, abort.signal, server)).tail;
      const work = this.dispatch.workloadOn(item, server);
      const record = () => this.deps.eta.record(work, this.progress.durations(jobId), item.seconds ?? 0);
      if (tail) tail = tail.then(record);
      else record();
    } catch (err) {
      moved = !!server && !abort.signal.aborted && serverDown(err);
      const message = err instanceof Error ? err.message : String(err);
      if (!moved) this.finish(item, abort.signal.aborted ? "cancelled" : "failed", abort.signal.aborted ? "Cancelled" : message);
    } finally {
      owner?.setBusy(false);
      this.deps.flash.dropSlots(jobId);
      if (tail) void tail.finally(() => this.progress.end(jobId));
      else this.progress.end(jobId);
      this.dispatch.runs.delete(jobId);
      if (moved && server) this.requeue(item, server);
      this.emitQueue();
      this.pump();
    }
  }

  private requeue(item: QueuedJob, server: RemoteServer) {
    console.warn(`${server.name()} could not make "${item.job.label}", sending it somewhere else`);
    (item.avoid ??= new Set()).add(server.id);
    void server.check();
    for (const songId of item.songIds) {
      const song = this.songs.get(songId);
      if (song && song.status !== "done") this.setSongStatus(songId, "queued");
    }
    this.stage(item, "queued");
    this.queue.unshift(item);
  }

  private async run(item: QueuedJob, signal: AbortSignal, server: RemoteServer | null) {
    const { plan, songIds } = item;
    const jobId = item.job.id;
    const away = !!server;
    this.progress.begin(item.job, plan.needsLm ? ["compose", "render", "decode", "save"] : ["encode", "render", "decode", "save"], songIds.length, server ? `Sending it to ${server.name()}` : this.engine.isReady() ? "" : "Starting the engine", true);
    if (!away) {
      if (!this.engine.isReady()) {
        await this.engine.start();
        if (!this.engine.isReady()) throw new Error(this.engine.status().message || "The engine is not running");
      }
    }
    const client = server ? server.client : this.engine.client;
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
      if (songIds.length > 1 && plain && !plan.tracks && plan.taskType !== "lego" && this.deps.settings.server().ditBatch && (away || this.engine.features().lmBatch)) {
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
    const bitrate = Number(plan.base.mp3_bitrate ?? 320);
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
