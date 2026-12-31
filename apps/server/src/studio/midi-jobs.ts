import { request } from "node:http";
import type { HeardTrack, StudioMidiMode, StudioMidiState } from "@runo/shared";
import { toF32Mono } from "../audio/ffmpeg";
import { newId } from "../db/database";

type Job = { path: string; from: number; seconds: number; mode: StudioMidiMode; engine: string; model: string };
type Item = StudioMidiState & { userId: string; job: Job; stop: AbortController; endedAt: number };

const rate = 44100;
const maxPerUser = 3;
const keepMs = 10 * 60 * 1000;
const maxMs = 15 * 60 * 1000;
const maxSeconds = 20 * 60;
const edge = "runo-studio-notes-part";

let shared: StudioMidi | null = null;
export const studioMidi = () => (shared ??= new StudioMidi());

const partOf = (name: string, more = "") => `--${edge}\r\ncontent-disposition: form-data; name="${name}"${more}\r\n\r\n`;

function listen({ engine, model, mode }: Job, audio: Buffer, signal: AbortSignal) {
  return new Promise<HeardTrack[]>((done, fail) => {
    const head = Buffer.from(`${partOf("request")}${JSON.stringify({ mode, rate, channels: 1, file: model })}\r\n${partOf("audio", '; filename="audio.f32"')}`);
    const tail = Buffer.from(`\r\n--${edge}--\r\n`);
    const req = request(`${engine}/studio/notes`, { method: "POST", agent: false, signal, headers: { "content-type": `multipart/form-data; boundary=${edge}`, "content-length": head.length + audio.length + tail.length } }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (d: Buffer) => parts.push(d));
      res.on("error", fail);
      res.on("end", () => {
        try {
          const body = JSON.parse(Buffer.concat(parts).toString("utf8")) as { tracks?: HeardTrack[]; error?: string };
          if (body.tracks) done(body.tracks);
          else fail(new Error(body.error || "The engine could not listen to that"));
        } catch {
          fail(new Error(`The engine could not listen to that (${res.statusCode})`));
        }
      });
    });
    req.on("error", fail);
    req.write(head);
    req.write(audio);
    req.end(tail);
  });
}

class StudioMidi {
  private items = new Map<string, Item>();
  private going = false;

  constructor() {
    setInterval(() => {
      for (const item of this.items.values()) if (item.endedAt && Date.now() - item.endedAt > keepMs) this.items.delete(item.id);
    }, 60 * 1000).unref();
  }

  busy(userId: string) {
    return [...this.items.values()].filter((m) => m.userId === userId && !m.endedAt).length >= maxPerUser;
  }

  start(userId: string, job: Job) {
    const item: Item = { id: newId(), userId, job, stop: new AbortController(), endedAt: 0, stage: "waiting", progress: 0, error: "", tracks: [] };
    this.items.set(item.id, item);
    void this.next();
    return this.stateOf(item);
  }

  private stateOf = ({ id, stage, progress, error, tracks }: Item): StudioMidiState => ({ id, stage, progress, error, tracks });

  state(id: string, userId: string) {
    const item = this.items.get(id);
    return item?.userId === userId ? this.stateOf(item) : null;
  }

  drop(id: string, userId: string) {
    const item = this.items.get(id);
    if (item?.userId !== userId) return;
    this.items.delete(id);
    item.stop.abort();
  }

  private async next() {
    if (this.going) return;
    this.going = true;
    try {
      for (;;) {
        const item = [...this.items.values()].find((m) => m.stage === "waiting");
        if (!item) return;
        await this.run(item);
      }
    } finally {
      this.going = false;
    }
  }

  private async run(item: Item) {
    const { job, stop } = item;
    item.stage = "running";
    const watch = setInterval(() => {
      fetch(`${job.engine}/studio/notes/status`, { signal: AbortSignal.timeout(2000) })
        .then((r) => r.json() as Promise<{ progress?: number }>)
        .then(({ progress }) => (item.progress = Math.max(item.progress, 0.05 + 0.95 * (progress ?? 0))), () => undefined);
    }, 300);
    try {
      const whole = await toF32Mono(job.path, rate);
      stop.signal.throwIfAborted();
      const from = Math.min(whole.length, Math.round(job.from * rate) * 4);
      const audio = whole.subarray(from, job.seconds > 0 ? from + Math.round(job.seconds * rate) * 4 : undefined);
      if (audio.length > maxSeconds * rate * 4) throw new Error("That recording is too long, the limit is 20 minutes");
      item.progress = 0.05;
      const heard = await listen(job, audio, AbortSignal.any([stop.signal, AbortSignal.timeout(maxMs)]));
      item.tracks = heard.map((t) => ({ ...t, notes: t.notes.map(([on, off, pitch, velocity]) => [on + job.from, off + job.from, pitch, velocity]) }));
      Object.assign(item, { stage: "done", progress: 1 });
    } catch (err) {
      const message = err instanceof Error ? err.message : "The notes could not be made";
      if (!stop.signal.aborted) console.error(`making notes failed: ${message}`);
      Object.assign(item, { stage: "failed", error: message });
    } finally {
      clearInterval(watch);
      item.endedAt = Date.now();
    }
  }
}
