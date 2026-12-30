import { existsSync } from "node:fs";
import { voiceClipMinutes, type ProgressPhase, type VoiceKind, type VoiceSettings } from "@runo/shared";
import { f32ToFlacFile, filterF32, toF32Pcm48k, toMp3 } from "../audio/ffmpeg";
import { songMasterPath, writeSongFiles } from "../audio/files";
import { bestSongAudio } from "../audio/wav";
import { voiceSharedPath } from "../setup/runo-manifest";
import { isDropped } from "./clips";
import { mainDevice } from "./devices";
import type { QueuedJob } from "./pipeline";
import type { RunoHost } from "./runo-host";
import { bytes, floats } from "./floats";
import { level, pullStem } from "./pull-stem";
import type { SeparationPlan } from "./separate";
import type { SeparationHelpers } from "./separation-job";
import { transformFilter } from "./transform";
import type { RemoteServer } from "./servers";
import { convertAway, type AwayCall } from "./voice-away";
import { convertVoice } from "./voice-client";

export type VoiceSink = {
  paths: string[];
  save: (index: number, pcm: Buffer) => Promise<void>;
  finish: () => void;
  undo: () => Promise<void>;
};

export type Conversion = {
  voice: { name: string; file: string; kind: VoiceKind };
  settings: VoiceSettings;
  split: SeparationPlan | null;
  rest: boolean;
  sourceId: string;
  sink?: VoiceSink;
};

const rate = 48000;
export const limiter = "alimiter=limit=0.97:level=false";

export function backingShift(pitch: number) {
  return ((((pitch % 12) + 18) % 12) - 6) || 0;
}

export function soundWork({ separation, conversion, sourceSeconds: seconds = 0 }: Pick<QueuedJob, "separation" | "conversion" | "sourceSeconds">): { phases: ProgressPhase[]; model: string; clips: number; seconds: number; kind?: string } | null {
  if (separation) {
    const work = { model: `separate|${separation.plan.models.join("+")}`, clips: 1, seconds };
    if (separation.drying) return { ...work, phases: ["render", "save"] };
    return separation.sink ? { ...work, phases: ["render", "encode"], kind: "studio" } : { ...work, phases: ["render", "encode", "save"] };
  }
  return conversion ? { phases: ["encode", "render", "save"], model: `voice|${conversion.split?.models.join("+") ?? ""}`, clips: 1, seconds } : null;
}

function toMono(stereo: Float32Array) {
  const out = new Float32Array(stereo.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = ((stereo[i * 2] as number) + (stereo[i * 2 + 1] as number)) / 2;
  return out;
}

export function without(all: Float32Array, part: Float32Array) {
  const out = new Float32Array(all.length);
  for (let i = 0; i < out.length; i++) out[i] = (all[i] as number) - (part[i] ?? 0);
  return out;
}

function layer(voice: Float32Array, gain: number, under: Float32Array | null) {
  const out = new Float32Array(under ? under.length : voice.length * 2);
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    const v = (voice[i >> 1] ?? 0) * gain + (under?.[i] ?? 0);
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  return { out, peak };
}

export class VoiceJob {
  constructor(
    private h: SeparationHelpers,
    private runo: RunoHost,
    private server: RemoteServer | null = null,
  ) {}

  async run(item: QueuedJob, job: Conversion, signal: AbortSignal) {
    const jobId = item.job.id;
    this.h.progress.begin(item.job, job.split ? ["encode", "render", "save"] : ["render", "save"], 1, "Reading the audio");
    this.h.stage(item, "synth");
    for (const id of item.songIds) this.h.setSongStatus(id, "generating");
    if (!existsSync(job.voice.file)) throw new Error("That voice was deleted");
    if (job.sink) await this.runStudio(jobId, job, job.sink, signal);
    else await this.runSong(item, job, signal);
    const done = this.h.jobs.setStage(jobId, "done");
    if (done) this.h.events.emit({ type: "job", job: done });
  }

  private async runStudio(jobId: string, job: Conversion, sink: VoiceSink, signal: AbortSignal) {
    try {
      for (const [i, path] of sink.paths.entries()) {
        const { pcm, peak } = await this.sing(jobId, job, path, signal, i, sink.paths.length);
        await sink.save(i, peak > 0.99 ? await filterF32(bytes(pcm), limiter) : bytes(pcm));
        if (signal.aborted) throw new Error("Cancelled");
      }
    } catch (err) {
      await sink.undo();
      throw err;
    }
    sink.finish();
  }

  private async runSong(item: QueuedJob, job: Conversion, signal: AbortSignal) {
    const songId = item.songIds[0] as string;
    const source = this.h.songs.get(job.sourceId);
    if (!source) throw new Error("The song it was converting was deleted");
    const { pcm, peak } = await this.sing(item.job.id, job, await bestSongAudio(this.h.engine, source, source.id), signal, 0, 1);
    if (signal.aborted) throw new Error("Cancelled");
    if (isDropped(songId)) return;
    this.h.setSongStatus(songId, "finishing");
    this.h.progress.phase(item.job.id, "save", "Saving the song");
    const master = songMasterPath(songId);
    await f32ToFlacFile(bytes(pcm), master, peak > 0.99 ? limiter : undefined);
    await writeSongFiles(songId, await toMp3(master, this.h.settings.get().mp3Bitrate), null);
    const song = this.h.songs.update(songId, { status: "done", error: "", duration: Math.round((pcm.length / 2 / rate) * 100) / 100 });
    if (song) this.h.events.emit({ type: "song", song });
  }

  private async here(pcm: Buffer, call: AwayCall, signal: AbortSignal, onProgress: (done: number) => void) {
    await this.runo.ensure();
    const device = mainDevice(this.h.settings.get());
    return convertVoice(this.runo.base(), pcm, { ...call, shared: voiceSharedPath(), ...(device ? { device } : {}) }, signal, onProgress);
  }

  private async sing(jobId: string, job: Conversion, path: string, signal: AbortSignal, index: number, count: number) {
    const full = floats(await toF32Pcm48k(path));
    if (full.length / 2 / rate > voiceClipMinutes * 60 + 1) throw new Error(`That is longer than ${voiceClipMinutes} minutes, cut it shorter first`);
    if (full.length / 2 / rate < 0.1) throw new Error("That clip is too short to convert");
    const at = (done: number) => Math.round(((index + done) / count) * 100);
    const { stem, wet } = job.split ? await pullStem(this.h, job.split, full, signal, (done) => this.h.progress.stepTo(jobId, "encode", job.split?.summary === "Remove Reverb" ? "Taking the reverb off" : "Pulling out the vocals", at(done), 100), true) : { stem: full, wet: full };
    const under = job.split && job.rest && wet !== full ? without(full, wet) : null;
    const dry = toMono(stem);
    const label = count > 1 ? `Singing it as ${job.voice.name}, ${index + 1} of ${count}` : `Singing it as ${job.voice.name}`;
    this.h.progress.stepTo(jobId, "render", label, at(0), 100);
    const { pitch, index: match, rvcIndex, protect, loudness, breath, speaker, seed } = job.settings;
    const call = { file: job.voice.file, pitch, index: (job.voice.kind === "rvc" ? rvcIndex : match) / 100, protect: 0.5 - protect / 200, loudness: loudness / 100, breath: breath / 100, speaker, seed };
    const show = (done: number) => this.h.progress.stepTo(jobId, "render", label, at(done), 100);
    const voice = floats(this.server ? await convertAway(this.server.access(), bytes(dry), call, signal, show) : await this.here(bytes(dry), call, signal, show));
    const made = level(voice);
    const gain = made > 1e-6 ? Math.min(4, Math.max(0.25, level(dry) / made)) : 1;
    const shift = backingShift(pitch);
    const moved = under && shift ? floats(await filterF32(bytes(under), transformFilter({ pitch: shift, tempo: 1 }))) : under;
    const { out, peak } = layer(voice, gain, moved);
    return { pcm: out, peak };
  }
}
