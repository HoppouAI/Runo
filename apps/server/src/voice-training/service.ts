import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { copyFile, rename, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { voicePresetInfo, voiceTrainActive, VoiceTrainPoint, voiceTrainLimits, type User, type VoiceTrainClip, type VoiceTraining, type VoiceTrainSource } from "@runo/shared";
import { f32ToFlacFile, flacSeconds, toFlacFile, toF32Pcm48k } from "../audio/ffmpeg";
import { hasSongAudio } from "../audio/files";
import { bestSongAudio } from "../audio/wav";
import { userDir, usersRoot } from "../auth/folders";
import { currentUser, localUserId, runAs } from "../auth/scope";
import type { AppContext } from "../context";
import { newId, nowIso, type Db } from "../db/database";
import { VoiceTrainingsRepo, type StoredTraining, type TrainRequest } from "../db/repos/voice-trainings";
import { bytes, floats } from "../engine/floats";
import { pullStem } from "../engine/pull-stem";
import { vocalSplit } from "../engine/voice-start";
import { moveFile } from "../uploads/chunks";
import { hasRecordings, takeRecordings } from "./recordings";
import { trainArgs, TrainerFailure, TrainerRun, type TrainEvent, type TrainResult } from "./run";
import { TrainerToolkit } from "./toolkit";

export class TrainingProblem extends Error {}

type Live = { item: StoredTraining; run: TrainerRun | null; abort: AbortController; wants: "stop" | "delete" | null; yielding: boolean };

const splitMinutes = 10;
const yieldWhenLeft = 30;
const keepDays = 14;
const day = 24 * 3600 * 1000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isActive = (t: VoiceTraining) => voiceTrainActive.includes(t.status);

export class VoiceTrainings {
  readonly toolkit = new TrainerToolkit();
  private repo: VoiceTrainingsRepo;
  private live: Live | null = null;
  private pumping = false;
  private closing = false;

  constructor(
    db: Db,
    private ctx: () => AppContext,
  ) {
    this.repo = new VoiceTrainingsRepo(db);
  }

  active() {
    return this.live !== null;
  }

  list() {
    const live = this.live?.item.training;
    return this.repo.list().map((t) => (live?.id === t.id ? live : t.status === "waiting" && live && !t.message ? { ...t, message: "Waiting for another voice to finish training" } : t));
  }

  begin() {
    for (const { training, userId } of this.repo.unfinished()) {
      const work = resolve(this.folder(training.id, userId), "work");
      if (existsSync(work)) writeFileSync(resolve(work, "STOP"), "");
      this.repo.save({ ...training, status: "waiting", message: training.step ? "Runo was restarted, it goes on from its last save" : "", secondsLeft: null, stopping: false });
    }
    void this.sweep();
    void this.pump();
  }

  close() {
    this.closing = true;
    this.live?.run?.kill();
  }

  private folder(id: string, userId?: string) {
    return resolve(userDir("voiceTraining", userId), id);
  }

  private clipPath(id: string) {
    return resolve(userDir("voiceTraining"), "clips", `${id}.flac`);
  }

  async addClip(path: string, name: string): Promise<VoiceTrainClip> {
    const id = newId();
    const dest = this.clipPath(id);
    mkdirSync(resolve(dest, ".."), { recursive: true });
    const limit = voiceTrainLimits.clipMinutes * 60;
    try {
      await toFlacFile(path, dest, limit + 5);
    } catch {
      await rm(dest, { force: true });
      throw new TrainingProblem("That file has no audio Runo can read");
    }
    const length = await flacSeconds(dest);
    if (length < 0.5 || length > limit + 1) {
      await rm(dest, { force: true });
      throw new TrainingProblem(length < 0.5 ? "That file is too short to train on" : `That file is longer than ${voiceTrainLimits.clipMinutes} minutes, cut it into parts first`);
    }
    return { id, name: name.replace(/\.[^.]+$/, "").slice(0, 160) || "Recording", seconds: Math.round(length * 10) / 10 };
  }

  async removeClip(id: string) {
    await rm(this.clipPath(id), { force: true });
  }

  private base(request: TrainRequest) {
    if (!request.base) return null;
    const { voiceId, recordingsOf } = request.base;
    if (!this.toolkit.further()) throw new TrainingProblem("The voice trainer on this server is too old to train a voice further. Staff can update it in Settings, Voice conversion");
    const voice = this.ctx().voiceModels.get(voiceId);
    if (!voice) throw new TrainingProblem("The voice you want to train further is gone");
    const before = recordingsOf ? this.repo.get(recordingsOf)?.training : null;
    if (recordingsOf && !(before && !isActive(before) && hasRecordings(this.folder(before.id)))) throw new TrainingProblem("The recordings from last time are not kept anymore, add them again");
    return { voice, before };
  }

  private split(source: VoiceTrainSource, request: TrainRequest) {
    const { leadOnly, dry } = request.settings;
    const found = vocalSplit(this.ctx(), { source: source.music ? "song" : "vocals", leadOnly, dry });
    if ("problem" in found) throw new TrainingProblem(found.problem);
    return found.plan;
  }

  private async sourceSeconds(source: VoiceTrainSource) {
    if (source.from === "clip") {
      if (!existsSync(this.clipPath(source.id))) throw new TrainingProblem("One of the uploaded files is gone, add it again");
      return flacSeconds(this.clipPath(source.id));
    }
    const song = this.ctx().songs.get(source.id);
    if (!song || song.status !== "done" || !hasSongAudio(song.id)) throw new TrainingProblem("One of the songs is gone or still being made, take it off the list");
    return song.duration;
  }

  async start(request: TrainRequest): Promise<VoiceTraining> {
    if (this.toolkit.state() !== "ready") throw new TrainingProblem("Voice training is not set up on this server");
    if (this.repo.waiting() >= voiceTrainLimits.waiting) throw new TrainingProblem(`You already have ${voiceTrainLimits.waiting} voices training or waiting, let one finish first`);
    const base = this.base(request);
    const lengths: number[] = [base?.before?.audioSeconds ?? 0];
    for (const source of request.sources) {
      const seconds = await this.sourceSeconds(source);
      if (this.split(source, request) && seconds > splitMinutes * 60) throw new TrainingProblem(`Pulling the vocals out works on audio up to ${splitMinutes} minutes, cut the longer ones first`);
      lengths.push(seconds);
    }
    const total = lengths.reduce((a, b) => a + b, 0);
    if (total < voiceTrainLimits.minSeconds) throw new TrainingProblem(`Add at least ${voiceTrainLimits.minSeconds} seconds of audio, 5 to 10 minutes works much better`);
    if (total > voiceTrainLimits.totalMinutes * 60) throw new TrainingProblem(`That is more than ${voiceTrainLimits.totalMinutes / 60} hours of audio, take some off`);
    const training: VoiceTraining = {
      id: newId(),
      name: request.name,
      preset: request.preset,
      status: "waiting",
      message: "",
      percent: 0,
      secondsLeft: null,
      step: 0,
      steps: request.settings.steps || voicePresetInfo[request.preset].steps,
      sources: request.sources.length + (base?.before?.sources ?? 0),
      audioSeconds: Math.round(total),
      warnings: [],
      points: [],
      keptStep: 0,
      early: false,
      autoStop: request.settings.autoStop,
      reason: "",
      gainStep: 0,
      epoch: 0,
      stepMs: 0,
      memoryMb: 0,
      cardMb: 0,
      card: "",
      seconds: 0,
      stopping: false,
      canResume: false,
      voiceId: null,
      baseId: base?.voice.id ?? null,
      baseName: base?.voice.name ?? "",
      startScore: null,
      recordings: false,
      createdAt: nowIso(),
    };
    const folder = this.folder(training.id);
    const audio = resolve(folder, "clips");
    mkdirSync(audio, { recursive: true });
    if (base) await copyFile(this.ctx().voiceModels.file(base.voice.id), resolve(folder, "base.gguf"));
    if (base?.before) await takeRecordings(this.folder(base.before.id), folder);
    for (const source of request.sources) if (source.from === "clip") await moveFile(this.clipPath(source.id), resolve(audio, `${source.id}.flac`));
    this.repo.add(training, request);
    void this.pump();
    return training;
  }

  stop(id: string) {
    const stored = this.repo.get(id);
    if (!stored || !isActive(stored.training)) return null;
    if (this.live?.item.training.id === id) {
      this.live.wants = "stop";
      this.live.abort.abort();
      this.live.run?.stop();
      return this.show(this.live.item, { stopping: true });
    }
    return this.show(stored, { status: "stopped", message: "Stopped before it started", canResume: true, stopping: false });
  }

  resume(id: string) {
    const stored = this.repo.get(id);
    if (!stored) return null;
    if (isActive(stored.training) || !stored.training.canResume) throw new TrainingProblem("There is nothing left to go on with");
    if (this.toolkit.state() !== "ready") throw new TrainingProblem("Voice training is not set up on this server");
    if (this.repo.waiting() >= voiceTrainLimits.waiting) throw new TrainingProblem("Let one of your other voices finish first");
    this.repo.requeue(id, nowIso());
    const training = this.show(stored, { status: "waiting", message: "", percent: 0, secondsLeft: null, canResume: false, stopping: false, reason: "", early: false });
    void this.pump();
    return training;
  }

  async remove(id: string) {
    const stored = this.repo.get(id);
    if (!stored) return false;
    if (this.live?.item.training.id === id) {
      this.live.wants = "delete";
      this.live.abort.abort();
      this.live.run?.kill();
      for (let i = 0; i < 60 && this.repo.get(id); i++) await pause(250);
      return true;
    }
    this.repo.remove(id);
    await this.wipe(this.folder(id));
    return true;
  }

  private wipe(dir: string) {
    return rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }).catch(() => undefined);
  }

  private show(item: StoredTraining, patch: Partial<VoiceTraining>, save = true) {
    Object.assign(item.training, patch);
    if (save) this.repo.save(item.training);
    this.as(item, () => this.ctx().events.emit({ type: "voiceTraining", training: { ...item.training } }));
    return item.training;
  }

  private owner(item: StoredTraining): User {
    return this.ctx().auth.user(item.userId) ?? this.ctx().auth.localUser();
  }

  private as<T>(item: StoredTraining, fn: () => T): T {
    return currentUser()?.id === item.userId ? fn() : runAs(this.owner(item), fn);
  }

  private async pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (!this.closing) {
        const item = this.repo.unfinished()[0];
        if (!item || this.toolkit.state() !== "ready") break;
        await runAs(this.owner(item), () => this.make(item));
      }
    } finally {
      this.pumping = false;
    }
  }

  private async make(item: StoredTraining) {
    const live: Live = { item, run: null, abort: new AbortController(), wants: null, yielding: false };
    this.live = live;
    const { training } = item;
    try {
      const result = await this.work(live);
      this.show(item, { status: "saving", message: "Saving the voice", percent: 100, secondsLeft: null });
      const stopped = result.status === "stopped";
      const better = result.improved !== false;
      const same = `It did not get better than ${training.baseName} yet, so there is no new voice`;
      const voiceId = result.voice_pth && better ? (await this.ctx().voiceModels.add(result.voice_pth, training.name, training.voiceId)).id : training.voiceId;
      this.show(item, { status: stopped ? "stopped" : "done", message: stopped && !voiceId ? (better ? "Stopped before there was a voice to keep" : same) : "", early: result.status === "stopped_early", reason: result.reason ?? "", keptStep: result.voice_step ?? training.keptStep, step: result.steps_done, voiceId, canResume: stopped, stopping: false, recordings: this.audioReady(item) && hasRecordings(this.folder(training.id)) });
      if (stopped) return;
      const folder = this.folder(training.id);
      await Promise.all(["work", "clips", "base.gguf"].map((name) => this.wipe(resolve(folder, name))));
      if (voiceId) this.ctx().events.toast("info", "Pick it on the Voice Conversion page", `${training.name} is done training`);
      else this.ctx().events.toast("info", "Your voice stays as it was", `More training did not make ${training.baseName} better`);
    } catch (err) {
      if (this.closing) return;
      const asked = live.wants !== null;
      const message = asked ? (training.voiceId ? "" : "Stopped before there was a voice to keep") : err instanceof Error ? err.message : String(err);
      const final = err instanceof TrainerFailure && ["no_audio", "audio_too_short", "bad_voice"].includes(err.code);
      this.show(item, { status: asked ? "stopped" : "failed", message, secondsLeft: null, stopping: false, canResume: !final });
      if (asked) return;
      this.ctx().events.toast("error", message, `${training.name} did not finish training`);
      this.ctx().incidents.record("server", "voice training failed", message, "");
    } finally {
      if (live.wants === "delete") {
        await this.wipe(this.folder(training.id));
        this.repo.remove(training.id);
      }
      this.live = null;
    }
  }

  private async work(live: Live): Promise<TrainResult> {
    const { training } = live.item;
    for (;;) {
      if (live.wants) throw new Error("Stopped");
      const beside = this.ctx().settings.server().voiceTraining.besideSongs;
      const ready = this.audioReady(live.item);
      if (!beside || !ready) await this.quiet(live);
      const attempt = async () => {
        const began = Date.now() - training.seconds * 1000;
        try {
          if (!ready) await this.gather(live);
          return beside && !ready ? null : await this.train(live, beside);
        } finally {
          training.seconds = Math.round((Date.now() - began) / 1000);
        }
      };
      const result = await (beside && ready ? attempt() : this.ctx().pipeline.hold(attempt));
      if (!result) continue;
      if (!live.yielding || live.wants) return result;
      live.yielding = false;
      this.show(live.item, { status: "waiting", message: `Letting a song go first, it goes on from step ${training.step.toLocaleString("en-US")}`, secondsLeft: null });
      await pause(1500);
    }
  }

  private async quiet(live: Live) {
    const { pipeline } = this.ctx();
    let calm = 0;
    while (calm < 2) {
      if (live.wants || this.closing) throw new Error("Stopped");
      calm = pipeline.isBusy() ? 0 : calm + 1;
      if (!calm && !live.item.training.message) this.show(live.item, { message: "Waiting for the songs in the queue to finish" });
      await pause(700);
    }
  }

  private file(item: StoredTraining, index: number) {
    return resolve(this.folder(item.training.id), "audio", `${String(index + 1).padStart(3, "0")}.flac`);
  }

  private audioReady(item: StoredTraining) {
    return item.request.sources.every((_, i) => existsSync(this.file(item, i)));
  }

  private async gather(live: Live) {
    const { item } = live;
    const { request, training } = item;
    mkdirSync(resolve(this.folder(training.id), "audio"), { recursive: true });
    for (const [i, source] of request.sources.entries()) {
      if (live.wants || this.closing) throw new Error("Stopped");
      const dest = this.file(item, i);
      if (existsSync(dest)) continue;
      const plan = this.split(source, request);
      const count = request.sources.length;
      const message = `${plan ? (source.music ? "Pulling out the vocals" : "Cleaning up the vocals") : "Reading the audio"}${count > 1 ? `, ${i + 1} of ${count}` : ""}`;
      const show = (done: number) => this.show(item, { status: "vocals", message, percent: Math.round(((i + done) / count) * 100), secondsLeft: null }, false);
      this.show(item, { status: "vocals", message, percent: Math.round((i / count) * 100) });
      const from = await this.sourcePath(training.id, source);
      const part = dest.replace(/\.flac$/, ".part.flac");
      if (plan) {
        const { engine, settings } = this.ctx();
        const ensureEngine = async () => {
          if (engine.isReady()) return;
          await engine.start();
          if (!engine.isReady()) throw new Error(engine.status().message || "The engine is not running");
        };
        const { stem } = await pullStem({ engine, settings, ensureEngine }, plan, floats(await toF32Pcm48k(from)), live.abort.signal, show);
        await f32ToFlacFile(bytes(stem), part);
      } else await toFlacFile(from, part);
      await rename(part, dest);
    }
  }

  private async sourcePath(id: string, source: VoiceTrainSource) {
    if (source.from === "clip") {
      const path = resolve(this.folder(id), "clips", `${source.id}.flac`);
      if (!existsSync(path)) throw new Error("One of the uploaded files is gone");
      return path;
    }
    const song = this.ctx().songs.get(source.id);
    if (!song || !hasSongAudio(song.id)) throw new Error("One of the songs was deleted before the training got to it");
    return bestSongAudio(this.ctx().engine, song, song.id);
  }

  private async train(live: Live, beside: boolean): Promise<TrainResult> {
    const { item } = live;
    const { training, request } = item;
    const work = resolve(this.folder(training.id), "work");
    this.show(item, { status: "preparing", message: "Loading the trainer", percent: 0, secondsLeft: null });
    if (!beside) await this.ctx().runo.freeMemory().catch(() => undefined);
    const songWaiting = beside ? undefined : setInterval(() => this.giveWay(live), 1000);
    try {
      for (let tries = 0; ; tries++) {
        if (live.wants || this.closing) throw new Error("Stopped");
        const run = new TrainerRun();
        live.run = run;
        try {
          return await run.start(trainArgs(training.name, resolve(this.folder(training.id), "audio"), work, request, this.ctx().settings.server().voiceTraining, resolve(this.folder(training.id), "base.gguf")), work, (e) => this.onEvent(live, e));
        } catch (err) {
          if (!(err instanceof TrainerFailure) || err.code !== "work_folder_busy" || tries > 30) throw err;
          writeFileSync(resolve(work, "STOP"), "");
          await pause(4000);
        }
      }
    } finally {
      clearInterval(songWaiting);
      live.run = null;
    }
  }

  private giveWay(live: Live) {
    const { training } = live.item;
    if (live.yielding || live.wants || !live.run || !this.ctx().pipeline.wanted()) return;
    if (training.status === "saving" || (training.status === "training" && training.secondsLeft !== null && training.secondsLeft < yieldWhenLeft)) return;
    live.yielding = true;
    live.run.stop();
    this.show(live.item, { message: "Pausing for a song" }, false);
  }

  private onEvent(live: Live, e: TrainEvent) {
    const { item } = live;
    const { training: t, request } = item;
    if (e.event === "start") this.show(item, { card: e.card.name, steps: e.steps });
    else if (e.event === "dataset") this.show(item, { audioSeconds: Math.round(e.seconds) });
    else if (e.event === "warning") {
      if (e.message && !["settings_changed", "bad_checkpoint", "gpu_busy"].includes(e.code) && !t.warnings.includes(e.message)) this.show(item, { warnings: [...t.warnings, e.message].slice(-6) });
    } else if (e.event === "eval") {
      if (e.raw_score === null) return;
      if (e.step === 0) return void (request.base && this.show(item, { startScore: e.raw_score }));
      const verdict = VoiceTrainPoint.shape.verdict.parse(e.verdict);
      const point = { step: e.step, raw: e.raw_score, score: e.score ?? e.raw_score, verdict };
      const gainStep = e.steps_without_gain === undefined ? t.gainStep : e.step - e.steps_without_gain;
      this.show(item, { points: [...t.points.filter((p) => p.step < e.step), point].slice(-400), keptStep: e.kept_step ?? t.keptStep, gainStep });
    } else if (e.event === "progress") {
      if (e.stage === "train") this.show(item, { status: "training", message: live.yielding ? t.message : "", step: e.step, steps: e.total, percent: e.percent, secondsLeft: e.seconds_left ?? null, epoch: e.epoch ?? t.epoch, stepMs: Math.round(e.ms_per_step ?? t.stepMs), memoryMb: Math.round(e.memory?.used_mb ?? t.memoryMb), cardMb: Math.round(e.memory?.card_total_mb ?? t.cardMb) }, false);
      else if (e.stage === "finish") this.show(item, { status: "saving", message: live.yielding ? t.message : "Saving the voice", percent: 100, secondsLeft: null }, false);
      else if (e.stage === "setup") this.show(item, { status: "preparing", message: "Getting the model ready", percent: 100, secondsLeft: null }, false);
      else this.show(item, { status: "preparing", message: e.stage === "download" ? "Downloading the base voice" : "Listening to your recordings", percent: e.percent, secondsLeft: null }, false);
    }
  }

  private async sweep() {
    const known = this.repo.ids();
    const others = existsSync(usersRoot()) ? readdirSync(usersRoot()).filter((id) => existsSync(resolve(usersRoot(), id, "voiceTraining"))) : [];
    for (const user of [localUserId, ...others]) {
      const root = userDir("voiceTraining", user);
      for (const name of readdirSync(root)) {
        const dir = resolve(root, name);
        const old = Date.now() - statSync(dir).mtimeMs;
        if (name === "clips") {
          for (const clip of readdirSync(dir)) if (Date.now() - statSync(resolve(dir, clip)).mtimeMs > day) await rm(resolve(dir, clip), { force: true });
        } else if (/^[\w-]{36}$/.test(name) && (known.has(name) ? this.expired(name, user, old) : old > day)) await this.wipe(dir);
      }
    }
  }

  private expired(id: string, userId: string, age: number) {
    if (age < keepDays * day) return false;
    const user = this.ctx().auth.user(userId);
    if (!user) return false;
    return runAs(user, () => {
      const stored = this.repo.get(id);
      if (!stored || isActive(stored.training)) return false;
      stored.training.canResume = stored.training.recordings = false;
      this.repo.save(stored.training);
      return true;
    });
  }
}
