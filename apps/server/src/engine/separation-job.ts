import type { Job, Song } from "@runo/shared";
import type { EventBus } from "../events";
import type { SongsRepo } from "../db/repos/songs";
import type { JobsRepo } from "../db/repos/jobs";
import type { SettingsRepo } from "../db/repos/settings";
import { isDropped } from "./clips";
import type { AceClient } from "./client";
import type { EngineSupervisor } from "./supervisor";
import type { ProgressTracker } from "./progress";
import type { QueuedJob } from "./pipeline";
import { latentDuration, songMasterPath, writeSongFiles } from "../audio/files";
import { f32ToWav, toMp3, toWav48k, wavDuration, wavToF32, writeFlac } from "../audio/ffmpeg";
import { bestSongAudio } from "../audio/wav";
import { DryJob, type Drying } from "./dry-job";
import { needsModelList, sepEngineRequest, type SeparationPlan } from "./separate";
import type { StemSink } from "./studio-split";
import { bytes, floats } from "./floats";
import { StemFeed, wavFrames } from "./stem-feed";

const silentPeak = 0.03;

async function wavWithout(song: Buffer, stem: Buffer) {
  const [all, part] = await Promise.all([wavToF32(song).then(floats), wavToF32(stem).then(floats)]);
  const left = all.map((v, i) => v - (part[i] ?? 0));
  return f32ToWav(bytes(left));
}

export type SeparationWork = { plan: SeparationPlan; sourceId: string; sink?: StemSink; drying?: Drying };

export type SeparationHelpers = {
  engine: EngineSupervisor;
  songs: SongsRepo;
  events: EventBus;
  jobs: JobsRepo;
  progress: ProgressTracker;
  settings: SettingsRepo;
  stage: (item: QueuedJob, stage: Job["stage"]) => void;
  setSongStatus: (songId: string, status: Song["status"], error?: string) => void;
  ensureEngine: () => Promise<void>;
};

export class SeparationJob {
  constructor(private h: SeparationHelpers) {}

  async run(item: QueuedJob, signal: AbortSignal) {
    const { plan, drying, sink } = item.separation as SeparationWork;
    if (drying) return new DryJob(this.h).run(item, plan, drying, signal);
    const remote = this.h.engine.servers.pick("stems", { sep: plan.models });
    this.h.progress.begin(item.job, sink ? ["render", "encode"] : ["render", "encode", "save"], 1, remote ? `Sending it to ${remote.name()}` : this.h.engine.isReady() ? "Reading the song" : "Starting the engine");
    await this.h.engine.servers.use("stems", { sep: plan.models }, (client) => this.separateOn(item, client, signal), async () => {
      await this.h.ensureEngine();
      return this.separateOn(item, this.h.engine.client, signal);
    });
  }

  private async encodeStem(wav: Buffer, signal: AbortSignal) {
    const encode = async (client: AceClient) => {
      const id = await client.submitVae({ audio: wav });
      if ((await client.wait(id, { signal })) !== "done") throw new Error("The engine could not encode the stem");
      return (await client.resultRaw(id)).body;
    };
    return this.h.engine.servers
      .use("encode", {}, encode, async () => {
        await this.h.ensureEngine();
        return encode(this.h.engine.client);
      })
      .catch((err: unknown) => {
        if (signal.aborted) throw err;
        return null;
      });
  }

  private async separateOn(item: QueuedJob, client: AceClient, signal: AbortSignal) {
    const { plan, sourceId, sink } = item.separation as SeparationWork;
    const { songIds } = item;
    const jobId = item.job.id;
    this.h.stage(item, "synth");
    for (const songId of songIds) this.h.setSongStatus(songId, "generating");
    const audioOf = async (id: string) => toWav48k(await bestSongAudio(this.h.engine, this.h.songs.get(id), id));
    const wav = sink ? await sink.read() : await audioOf(plan.vocalsFrom ?? sourceId);
    const asked = plan.vocalsFrom ? { ...plan, outputs: plan.outputs.filter((o) => o.from[0] !== "mix") } : plan;
    const passes = plan.steps.length;
    const have = needsModelList(plan) ? (await client.props(signal)).models.sep : [];
    const { fast, quality, stream } = this.h.settings.server().stems;
    const live = !!sink || stream;
    const id = await client.submitSeparate(wav, sepEngineRequest(asked, have, { fast, quality, stream: live }));
    const feed = live ? new StemFeed(client, id, (sink?.ids ?? songIds).slice(0, asked.outputs.length), wavFrames(wav), this.h.engine.streams, this.h.events) : null;
    const waiting = client.wait(id, {
      signal,
      onProgress: (s) => {
        feed?.pull(s.live);
        if (s.phase !== "separate") return this.h.progress.engine(jobId, s);
        const pass = Number(/^(\d+)\//.exec(s.detail ?? "")?.[1] ?? 1);
        const frac = s.total ? (s.step ?? 0) / s.total : 0;
        this.h.progress.stepTo(jobId, "render", passes > 1 ? `Separating the stems, pass ${pass} of ${passes}` : "Separating the stems", Math.round(((pass - 1 + frac) / passes) * 100), 100);
      },
    });
    const status = await waiting.catch((err: unknown) => {
      feed?.drop();
      throw err;
    });
    await feed?.close(status === "done");
    if (status !== "done") throw new Error(status === "cancelled" ? "Cancelled" : "Stem separation failed, check the engine logs");
    const parts = await client.resultParts(id);
    const rest = plan.vocalsFrom ? plan.outputs.find((o) => o.from[0] === "mix") : undefined;
    const taken = parts.find((p) => p.name === asked.outputs[0]?.track);
    if (rest && taken) parts.push({ headers: {}, name: rest.track, contentType: "audio/wav", body: await wavWithout(await audioOf(sourceId), Buffer.from(taken.body)) });
    const levels = JSON.parse(parts.find((p) => p.contentType.includes("json"))?.body.toString("utf8") ?? "{}") as { stems?: { name: string; peak: number }[] };
    const peaks = new Map((levels.stems ?? []).map((l) => [l.name, l.peak]));
    const quietPart = (track: string) => plan.dropSilent && (peaks.get(track) ?? 1) < silentPeak;
    if (sink) {
      const stems = plan.outputs.flatMap((out, index) => {
        const part = quietPart(out.track) ? undefined : parts.find((p) => p.name === out.track);
        return part ? [{ index, label: out.label, wav: Buffer.from(part.body) }] : [];
      });
      if (stems.length === 0 && !plan.outputs.every((out) => quietPart(out.track))) throw new Error("The engine did not return any stems");
      await sink.save(stems, (done, label) => this.h.progress.stepTo(jobId, "encode", `Saving ${label.toLowerCase()}, ${done + 1} of ${stems.length}`, done, stems.length), signal);
      return this.done(item);
    }
    const kept: { songId: string; wav: Buffer; label: string }[] = [];
    for (const [i, out] of plan.outputs.entries()) {
      const songId = songIds[i];
      if (!songId || isDropped(songId)) continue;
      const part = parts.find((p) => p.name === out.track);
      if (quietPart(out.track)) this.dropSong(songId);
      else if (!part) this.h.setSongStatus(songId, "failed", "The engine did not return this stem");
      else kept.push({ songId, wav: Buffer.from(part.body), label: out.label });
    }
    const bitrate = this.h.settings.get().mp3Bitrate;
    for (const [i, stem] of kept.entries()) {
      if (signal.aborted) throw new Error("Cancelled");
      if (isDropped(stem.songId)) continue;
      this.h.setSongStatus(stem.songId, "finishing");
      this.h.progress.stepTo(jobId, "encode", `Saving ${stem.label.toLowerCase()}, ${i + 1} of ${kept.length}`, i, kept.length);
      const [mp3, , latent] = await Promise.all([toMp3(stem.wav, bitrate), writeFlac(stem.wav, songMasterPath(stem.songId)), this.encodeStem(stem.wav, signal)]);
      if (isDropped(stem.songId)) continue;
      await writeSongFiles(stem.songId, mp3, latent);
      if (isDropped(stem.songId)) continue;
      const song = this.h.songs.update(stem.songId, { status: "done", error: "", duration: latent ? latentDuration(latent.length) : wavDuration(stem.wav), hasLatent: !!latent });
      if (song) this.h.events.emit({ type: "song", song });
    }
    this.h.progress.phase(jobId, "save", kept.length > 1 ? "Saving the stems" : "Saving the stem");
    this.done(item);
  }

  private done(item: QueuedJob) {
    const job = this.h.jobs.setStage(item.job.id, "done");
    if (job) this.h.events.emit({ type: "job", job });
  }

  private dropSong(songId: string) {
    this.h.songs.hardDelete(songId);
    this.h.events.emit({ type: "songRemoved", id: songId });
  }
}
