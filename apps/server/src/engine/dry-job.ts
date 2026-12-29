import { voiceClipMinutes } from "@runo/shared";
import { filterF32, toF32Pcm48k } from "../audio/ffmpeg";
import { bytes, floats } from "./floats";
import type { QueuedJob } from "./pipeline";
import { pullStem } from "./pull-stem";
import type { SeparationPlan } from "./separate";
import type { SeparationHelpers } from "./separation-job";
import { limiter, without, type VoiceSink } from "./voice-job";

export type Drying = { sink: VoiceSink; reverb: boolean };

const rate = 48000;

function peakOf(pcm: Float32Array) {
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  return peak;
}

export class DryJob {
  constructor(private h: SeparationHelpers) {}

  async run(item: QueuedJob, plan: SeparationPlan, { sink, reverb }: Drying, signal: AbortSignal) {
    const jobId = item.job.id;
    const count = sink.paths.length;
    this.h.progress.begin(item.job, ["render", "save"], 1, "Reading the audio");
    this.h.stage(item, "synth");
    const save = async (index: number, pcm: Float32Array) => sink.save(index, peakOf(pcm) > 0.99 ? await filterF32(bytes(pcm), limiter) : bytes(pcm));
    try {
      for (const [i, path] of sink.paths.entries()) {
        const full = floats(await toF32Pcm48k(path));
        const seconds = full.length / 2 / rate;
        if (seconds > voiceClipMinutes * 60 + 1) throw new Error(`That is longer than ${voiceClipMinutes} minutes, cut it shorter first`);
        if (seconds < 0.1) throw new Error("That clip is too short");
        const label = count > 1 ? `Taking the reverb off, ${i + 1} of ${count}` : "Taking the reverb off";
        const show = (done: number) => this.h.progress.stepTo(jobId, "render", label, Math.round(((i + done) / count) * 100), 100);
        show(0);
        const { stem } = await pullStem(this.h, plan, full, signal, show, true);
        await save(i, stem);
        if (reverb) await save(count + i, without(full, stem));
        if (signal.aborted) throw new Error("Cancelled");
      }
    } catch (err) {
      await sink.undo();
      throw err;
    }
    this.h.progress.phase(jobId, "save", "Saving");
    sink.finish();
    const done = this.h.jobs.setStage(jobId, "done");
    if (done) this.h.events.emit({ type: "job", job: done });
  }
}
