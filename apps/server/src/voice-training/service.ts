import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { copyFile, rename, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { voiceTrainActive, voiceTrainLimits, type User, type VoiceTraining, type VoiceTrainingList, type VoiceTrainSource } from "@runo/shared";
import { f32ToFlacFile, flacSeconds, toFlacFile, toF32Pcm48k } from "../audio/ffmpeg";
import { hasSongAudio } from "../audio/files";
import { bestSongAudio } from "../audio/wav";
import { userDir, usersRoot } from "../auth/folders";
import { currentUser, localUserId, runAs } from "../auth/scope";
import type { AppContext } from "../context";
import { nowIso, type Db } from "../db/database";
import { VoiceTrainingsRepo, type StoredTraining, type TrainRequest } from "../db/repos/voice-trainings";
import { bytes, floats } from "../engine/floats";
import { pullStem } from "../engine/pull-stem";
import { vocalSplit } from "../engine/voice-start";
import { moveFile } from "../uploads/chunks";
import type { RemoteServer } from "../engine/servers";
import { applyEvent } from "./apply-event";
import { AwayRun, dropAway } from "./away";
import { clipPath, TrainingProblem } from "./clips";
import { hasRecordings, takeRecordings } from "./recordings";
import { needOf, newTraining, planned, pretrainedNeed } from "./plan";
import { fromKeys, installedPretrained, mergeLists, pretrainedKeys } from "./pretrained";
import { nearlyDone, trainArgs, TrainerFailure, TrainerRun, type Trainer, type TrainEvent, type TrainResult } from "./run";
import { TrainerToolkit } from "./toolkit";

type Live = { item: StoredTraining; server: RemoteServer | null; run: Trainer | null; abort: AbortController; wants: "stop" | "delete" | null; yielding: boolean; near: boolean };

const splitMinutes = 10;
const keepDays = 14;
const day = 24 * 3600 * 1000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isActive = (t: VoiceTraining) => voiceTrainActive.includes(t.status);

export class VoiceTrainings {
  readonly toolkit = new TrainerToolkit();
  private repo: VoiceTrainingsRepo;
  private lives = new Map<string, Live>();
  private closing = false;
  private begun = false;

  constructor(
    db: Db,
    private ctx: () => AppContext,
  ) {
    this.repo = new VoiceTrainingsRepo(db);
  }

  active() {
    return TrainerRun.running > 0 || [...this.lives.values()].some((l) => !l.server);
  }

  pretrained() {
    return mergeLists([...(this.toolkit.rvc() ? [installedPretrained()] : []), ...this.ctx().engine.servers.all().map((s) => fromKeys(s.pretrained()))]);
  }

  trainer(): Omit<VoiceTrainingList, "trainings"> {
    const { servers } = this.ctx().engine;
    const pretrained = this.pretrained();
    return { trainer: servers.usable("train") ? "ready" : this.toolkit.state(), further: this.toolkit.further() || servers.usable("train", { further: true }), rvc: pretrained.length > 0, pretrained };
  }

  list() {
    return this.repo.list().map((t) => {
      const live = this.lives.get(t.id)?.item.training;
      if (live) return live;
      if (t.status !== "waiting") return t;
      const home = t.serverId ? this.ctx().engine.servers.find(t.serverId) : null;
      if (home && !home.usable("train")) return { ...t, message: `Waiting for ${home.name()}, it has the progress and is not reachable or turned off` };
      return this.lives.size && !t.message ? { ...t, message: "Waiting for another voice to finish training" } : t;
    });
  }

  begin() {
    for (const { training, userId } of this.repo.unfinished()) {
      const work = resolve(this.folder(training.id, userId), "work");
      if (existsSync(work)) writeFileSync(resolve(work, "STOP"), "");
      this.repo.save({ ...training, status: "waiting", message: training.step ? "Runo was restarted, it goes on from its last save" : "", secondsLeft: null, stopping: false });
    }
    void this.sweep();
    void this.ctx().engine.servers.check().finally(() => {
      this.begun = true;
      this.pump();
      setInterval(() => this.pump(), 15_000).unref();
    });
  }

  close() {
    this.closing = true;
    for (const live of this.lives.values()) live.run?.kill();
  }

  private folder(id: string, userId?: string) {
    return resolve(userDir("voiceTraining", userId), id);
  }

  private base(request: TrainRequest) {
    if (!request.base) return null;
    if (request.kind === "rvc") throw new TrainingProblem("Runo can only train HSVC voices further, start a new RVC voice instead");
    const { voiceId, recordingsOf } = request.base;
    if (!this.trainer().further) throw new TrainingProblem("The voice trainer on this server is too old to train a voice further. Staff can update it in Settings, Voice conversion");
    const voice = this.ctx().voiceModels.get(voiceId);
    if (!voice) throw new TrainingProblem("The voice you want to train further is gone");
    if (voice.kind !== "hsvc") throw new TrainingProblem("Runo can only train HSVC voices further, that one is an RVC voice");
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
      if (!existsSync(clipPath(source.id))) throw new TrainingProblem("One of the uploaded files is gone, add it again");
      return flacSeconds(clipPath(source.id));
    }
    const song = this.ctx().songs.get(source.id);
    if (!song || song.status !== "done" || !hasSongAudio(song.id)) throw new TrainingProblem("One of the songs is gone or still being made, take it off the list");
    return song.duration;
  }

  async start(request: TrainRequest): Promise<VoiceTraining> {
    if (this.trainer().trainer !== "ready") throw new TrainingProblem("Voice training is not set up on this server");
    if (this.repo.waiting() >= voiceTrainLimits.waiting) throw new TrainingProblem(`You already have ${voiceTrainLimits.waiting} voices training or waiting, let one finish first`);
    const base = this.base(request);
    const model = pretrainedNeed(request);
    if (model && !pretrainedKeys(this.pretrained()).includes(model)) throw new TrainingProblem("That pretrained model is not installed for this sample rate, pick another one");
    const lengths: number[] = [base?.before?.audioSeconds ?? 0];
    for (const source of request.sources) {
      const seconds = await this.sourceSeconds(source);
      if (this.split(source, request) && seconds > splitMinutes * 60) throw new TrainingProblem(`Pulling the vocals out works on audio up to ${splitMinutes} minutes, cut the longer ones first`);
      lengths.push(seconds);
    }
    const total = lengths.reduce((a, b) => a + b, 0);
    if (total < voiceTrainLimits.minSeconds) throw new TrainingProblem(`Add at least ${voiceTrainLimits.minSeconds} seconds of audio, 5 to 10 minutes works much better`);
    if (total > voiceTrainLimits.totalMinutes * 60) throw new TrainingProblem(`That is more than ${voiceTrainLimits.totalMinutes / 60} hours of audio, take some off`);
    const training = newTraining(request, { sources: request.sources.length + (base?.before?.sources ?? 0), seconds: Math.round(total), base: base?.voice, pretrained: this.pretrained().find((p) => p.key === request.settings.pretrained)?.name });
    const folder = this.folder(training.id);
    const audio = resolve(folder, "clips");
    mkdirSync(audio, { recursive: true });
    if (base) await copyFile(this.ctx().voiceModels.file(base.voice.id), resolve(folder, "base.gguf"));
    if (base?.before) await takeRecordings(this.folder(base.before.id), folder);
    for (const source of request.sources) if (source.from === "clip") await moveFile(clipPath(source.id), resolve(audio, `${source.id}.flac`));
    this.repo.add(training, request);
    this.pump();
    return training;
  }

  stop(id: string) {
    const stored = this.repo.get(id);
    if (!stored || !isActive(stored.training)) return null;
    const live = this.lives.get(id);
    if (live) {
      live.wants = "stop";
      live.abort.abort();
      live.run?.stop();
      return this.show(live.item, { stopping: true });
    }
    return this.show(stored, { status: "stopped", message: stored.training.step ? "" : "Stopped before it started", canResume: true, stopping: false });
  }

  resume(id: string) {
    const stored = this.repo.get(id);
    if (!stored) return null;
    if (isActive(stored.training) || !stored.training.canResume) throw new TrainingProblem("There is nothing left to go on with");
    if (this.trainer().trainer !== "ready") throw new TrainingProblem("Voice training is not set up on this server");
    if (this.repo.waiting() >= voiceTrainLimits.waiting) throw new TrainingProblem("Let one of your other voices finish first");
    this.repo.requeue(id, nowIso());
    const training = this.show(stored, { status: "waiting", message: "", percent: 0, secondsLeft: null, canResume: false, stopping: false, reason: "", early: false });
    this.pump();
    return training;
  }

  async remove(id: string) {
    const stored = this.repo.get(id);
    if (!stored) return false;
    const live = this.lives.get(id);
    if (live) {
      live.wants = "delete";
      live.abort.abort();
      live.run?.kill();
      for (let i = 0; i < 60 && this.repo.get(id); i++) await pause(250);
      return true;
    }
    this.repo.remove(id);
    this.forget(stored.training);
    await this.wipe(this.folder(id));
    return true;
  }

  private forget({ id, serverId }: VoiceTraining) {
    const server = serverId ? this.ctx().engine.servers.find(serverId) : null;
    if (server) void dropAway(server.access(), id);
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

  pump() {
    if (this.closing || !this.begun) return;
    for (const item of this.repo.unfinished()) {
      if (this.lives.has(item.training.id)) continue;
      const server = this.place(item);
      if (server === undefined) continue;
      const live: Live = { item, server, run: null, abort: new AbortController(), wants: null, yielding: false, near: false };
      this.lives.set(item.training.id, live);
      void runAs(this.owner(item), () => this.make(live)).finally(() => {
        this.lives.delete(item.training.id);
        this.pump();
      });
    }
  }

  private place({ training: t, request }: StoredTraining): RemoteServer | null | undefined {
    const { servers } = this.ctx().engine;
    const taken = new Set([...this.lives.values()].map((l) => l.server?.id ?? ""));
    const need = needOf(request);
    const here = this.toolkit.state() === "ready" && (!need.further || this.toolkit.further()) && (!need.pretrained || (this.toolkit.rvc() && pretrainedKeys(installedPretrained()).includes(need.pretrained)));
    const home = t.serverId ? servers.find(t.serverId) : null;
    if (home) return home.usable("train", need) && !taken.has(home.id) ? home : undefined;
    if (here && !t.serverId && t.step > 0) return taken.has("") ? undefined : null;
    const away = servers.all().find((s) => s.usable("train", need) && !taken.has(s.id));
    if (away) return away;
    if (!here || taken.has("")) return undefined;
    return this.ctx().settings.server().localSongs || !servers.usable("train", need) ? null : undefined;
  }

  private async make(live: Live) {
    const { item } = live;
    const { training } = item;
    const serverId = live.server?.id ?? "";
    const moved = training.step > 0 && training.serverId !== serverId;
    this.show(item, { serverId, where: live.server?.name() ?? "", ...(moved ? { step: 0, points: [], keptStep: 0, gainStep: 0, startScore: null } : {}) });
    try {
      const result = await this.work(live);
      this.show(item, { status: "saving", message: "Saving the voice", percent: 100, secondsLeft: null });
      const stopped = result.status === "stopped";
      const better = result.improved !== false;
      const same = `It did not get better than ${training.baseName} yet, so there is no new voice`;
      const voiceId = result.voice_pth && better ? (await this.ctx().voiceModels.add(result.voice_pth, training.name, training.voiceId)).id : training.voiceId;
      this.show(item, { status: stopped ? "stopped" : "done", message: stopped && !voiceId ? (better ? "Stopped before there was a voice to keep" : same) : "", early: result.status === "stopped_early", reason: result.reason ?? "", keptStep: result.voice_step ?? training.keptStep, step: result.steps_done, voiceId, canResume: stopped, stopping: false, recordings: this.audioReady(item) && hasRecordings(this.folder(training.id)) });
      if (stopped) return;
      this.forget(training);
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
        this.forget(training);
        await this.wipe(this.folder(training.id));
        this.repo.remove(training.id);
      }
    }
  }

  private async work(live: Live): Promise<TrainResult> {
    const { training } = live.item;
    if (live.server) return this.workAway(live, live.server);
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
      while (beside && TrainerRun.running > 0 && !live.wants) await pause(1000);
      const result = await (beside && ready ? attempt() : this.ctx().pipeline.hold(attempt));
      if (!result) continue;
      if (!live.yielding || live.wants) return result;
      live.yielding = false;
      this.show(live.item, { status: "waiting", message: `Letting a song go first, it goes on from step ${training.step.toLocaleString("en-US")}`, secondsLeft: null });
      await pause(1500);
    }
  }

  private async workAway(live: Live, server: RemoteServer) {
    const { item } = live;
    const { servers } = this.ctx().engine;
    if (!this.audioReady(item)) {
      const here = item.request.sources.some((s) => {
        const plan = this.split(s, item.request);
        return !!plan && !servers.usable("stems", { sep: plan.models });
      });
      if (here) {
        await this.quiet(live);
        await this.ctx().pipeline.hold(() => this.gather(live));
      } else await this.gather(live);
    }
    if (live.wants || this.closing) throw new Error("Stopped");
    this.show(item, { status: "preparing", message: `Connecting to ${server.name()}`, percent: 0, secondsLeft: null });
    const run = new AwayRun(() => server.access(), item.training.id);
    live.run = run;
    const began = Date.now() - item.training.seconds * 1000;
    try {
      return await run.start(planned(item), this.folder(item.training.id), (e) => this.onEvent(live, e));
    } finally {
      item.training.seconds = Math.round((Date.now() - began) / 1000);
      live.run = null;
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
          const spec = { kind: request.kind, preset: request.preset, settings: planned(live.item).settings, speaker: request.base?.speaker ?? 0 };
          const base = request.base ? resolve(this.folder(training.id), "base.gguf") : "";
          return await run.start(trainArgs(training.name, resolve(this.folder(training.id), "audio"), work, spec, this.ctx().settings.server().voiceTraining, base), work, (e) => this.onEvent(live, e));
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
    if (live.yielding || live.wants || live.near || !live.run || !this.ctx().pipeline.wanted()) return;
    live.yielding = true;
    live.run.stop();
    this.show(live.item, { message: "Pausing for a song" }, false);
  }

  private onEvent(live: Live, e: TrainEvent) {
    const { training, request } = live.item;
    live.near = nearlyDone(e, live.near);
    const change = applyEvent(training, e, { yielding: live.yielding, further: !!request.base, server: training.where });
    if (change) this.show(live.item, change.patch, change.save);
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
