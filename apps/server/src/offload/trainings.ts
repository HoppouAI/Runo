import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { rm, truncate } from "node:fs/promises";
import { resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { AwayStart, awayPart, type AwayState } from "../voice-training/away";
import { paths } from "../config";
import type { AppContext } from "../context";
import { nearlyDone, trainArgs, TrainerFailure, TrainerRun, type TrainEvent, type TrainResult } from "../voice-training/run";

type Ended = { result: TrainResult | null; error: { code: string; message: string } | null };
type Session = { id: string; spec: AwayStart; events: TrainEvent[]; run: TrainerRun | null; last: TrainResult | null; ended: Ended | null; stopping: boolean; dropped: boolean; pausing: boolean; near: boolean };

const uuid = "[0-9a-f-]{36}";
const fileName = /^(?:[\w-]{1,40}\.flac|base\.gguf)$/;
const keepMs = 14 * 24 * 3600 * 1000;
const mostFiles = 400;
const mostBytes = 8 * 1024 ** 3;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const folder = (id: string) => resolve(paths.servedTrainings, id);
const place = (id: string, name: string) => resolve(folder(id), name.endsWith(".flac") ? "audio" : ".", name);

function filesOf(id: string) {
  const out: Record<string, number> = {};
  const audio = resolve(folder(id), "audio");
  if (existsSync(audio)) for (const name of readdirSync(audio)) out[name] = statSync(resolve(audio, name)).size;
  if (existsSync(place(id, "base.gguf"))) out["base.gguf"] = statSync(place(id, "base.gguf")).size;
  return out;
}

function savedEnd(id: string): Ended | null {
  try {
    return JSON.parse(readFileSync(resolve(folder(id), "ended.json"), "utf8")) as Ended;
  } catch {
    return null;
  }
}

export class ServedTrainings {
  private sessions = new Map<string, Session>();

  constructor(
    private ctx: AppContext,
    private quiet: () => boolean,
  ) {
    mkdirSync(paths.servedTrainings, { recursive: true });
    void this.sweep();
    setInterval(() => void this.sweep(), 6 * 3600 * 1000).unref();
  }

  private live() {
    return [...this.sessions.values()].find((s) => !s.ended);
  }

  private beside() {
    return this.ctx.settings.server().voiceTraining.besideSongs;
  }

  async room() {
    const s = this.live();
    if (!s?.run || this.beside()) return;
    this.giveWay(s);
    while (s.run) await pause(200);
  }

  close() {
    for (const s of this.sessions.values()) s.run?.kill();
  }

  private giveWay(s: Session) {
    if (s.pausing || s.stopping || s.near || !s.run) return;
    s.pausing = true;
    s.run.stop();
  }

  view(id: string, from: number): AwayState {
    const s = this.sessions.get(id);
    const ended = s ? s.ended : savedEnd(id);
    const events = s?.events ?? [];
    return { state: ended ? "ended" : s ? "running" : "none", files: filesOf(id), events: events.slice(from), next: events.length, result: ended?.result ? { ...ended.result, voice_pth: ended.result.voice_pth ? "voice" : null } : null, error: ended?.error ?? null };
  }

  start(id: string, spec: AwayStart) {
    const live = this.live();
    if (live) return live.id === id ? "" : "That server is training another voice";
    if (this.ctx.voiceTrainings.toolkit.state() !== "ready") return "The voice trainer is not installed on that server";
    if (spec.kind === "rvc" && !this.ctx.voiceTrainings.toolkit.rvc()) return "That server cannot train RVC voices yet, update its voice trainer";
    const s: Session = { id, spec, events: [], run: null, last: null, ended: null, stopping: false, dropped: false, pausing: false, near: false };
    this.sessions.set(id, s);
    void this.work(s)
      .then(
        (result): Ended => ({ result, error: null }),
        (err: unknown): Ended => ({ result: null, error: { code: err instanceof TrainerFailure ? err.code : "internal", message: err instanceof Error ? err.message : String(err) } }),
      )
      .then(async (ended) => {
        s.ended = ended;
        if (s.dropped) await this.wipe(id);
        else writeFileSync(resolve(folder(id), "ended.json"), JSON.stringify(ended));
      })
      .catch((err: unknown) => console.error("a served training could not be saved", err));
    return "";
  }

  stop(id: string) {
    const s = this.sessions.get(id);
    if (!s || s.ended) return;
    s.stopping = true;
    s.run?.stop();
  }

  async drop(id: string) {
    const s = this.sessions.get(id);
    if (s && !s.ended) {
      s.stopping = s.dropped = true;
      s.run?.kill();
      return;
    }
    await this.wipe(id);
  }

  voice(id: string) {
    const path = (this.sessions.get(id)?.ended ?? savedEnd(id))?.result?.voice_pth;
    return path && resolve(path).startsWith(folder(id)) && existsSync(path) ? path : null;
  }

  private async wipe(id: string) {
    this.sessions.delete(id);
    await rm(folder(id), { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }).catch(() => undefined);
  }

  private async work(s: Session): Promise<TrainResult> {
    await rm(resolve(folder(s.id), "ended.json"), { force: true });
    for (;;) {
      const free = await this.wait(s);
      if (!free) {
        if (s.last) return s.last;
        throw new TrainerFailure("stopped", "Stopped before it started");
      }
      const beside = this.beside();
      const result = await (beside ? this.once(s, true) : this.ctx.pipeline.hold(() => this.once(s, false)));
      s.last = result ?? s.last;
      if (result && (!s.pausing || s.stopping)) return result;
      s.pausing = false;
      s.events.push({ event: "waiting", message: "Letting a song go first, it goes on after that" });
    }
  }

  private async wait(s: Session) {
    let calm = 0;
    let told = false;
    while (calm < 2) {
      if (s.stopping) return false;
      const busy = TrainerRun.running > 0 || (!this.beside() && (this.ctx.pipeline.isBusy() || !this.quiet()));
      calm = busy ? 0 : calm + 1;
      if (busy && !told && !s.last) s.events.push({ event: "waiting", message: "Waiting for that server to have a free moment" });
      told ||= busy;
      await pause(500);
    }
    return true;
  }

  private async once(s: Session, beside: boolean) {
    if (s.stopping) return s.last;
    const { spec, id } = s;
    const work = resolve(folder(id), "work");
    if (!beside) await this.ctx.runo.freeMemory().catch(() => undefined);
    const run = new TrainerRun();
    s.run = run;
    s.near = false;
    const watch = beside ? undefined : setInterval(() => (this.ctx.pipeline.wanted() || !this.quiet()) && this.giveWay(s), 1000);
    try {
      return await run.start(trainArgs(spec.name, resolve(folder(id), "audio"), work, spec, this.ctx.settings.server().voiceTraining, spec.further ? place(id, "base.gguf") : ""), work, (e) => {
        s.near = nearlyDone(e, s.near);
        s.events.push(e);
      });
    } finally {
      clearInterval(watch);
      s.run = null;
    }
  }

  private async sweep() {
    for (const id of readdirSync(paths.servedTrainings)) {
      if (this.live()?.id === id) continue;
      if (Date.now() - statSync(folder(id)).mtimeMs > keepMs) await this.wipe(id);
    }
  }

  async receive(id: string, name: string, offset: number, body: ReadableStream) {
    const path = place(id, name);
    mkdirSync(resolve(path, ".."), { recursive: true });
    const have = existsSync(path) ? statSync(path).size : 0;
    const files = filesOf(id);
    if (offset > have || Object.keys(files).length > mostFiles || Object.values(files).reduce((a, b) => a + b, 0) > mostBytes) return false;
    if (have > offset) await truncate(path, offset);
    await pipeline(Readable.fromWeb(body), createWriteStream(path, { flags: "a" }));
    return true;
  }

  busy(id: string) {
    return this.live()?.id === id;
  }
}

export function serveTrainings(app: Hono, trainings: ServedTrainings) {
  app.get(`/train/:id{${uuid}}`, (c) => c.json(trainings.view(c.req.param("id"), Math.max(0, Number(c.req.query("from")) || 0))));

  app.put(`/train/:id{${uuid}}/files/:name`, bodyLimit({ maxSize: awayPart + 1024, onError: (c) => c.json({ error: "That part is too big" }, 413) }), async (c) => {
    const { id, name } = c.req.param();
    const offset = Number(c.req.query("offset"));
    const body = c.req.raw.body;
    if (!fileName.test(name) || !Number.isInteger(offset) || offset < 0 || !body) return c.json({ error: "That request makes no sense" }, 400);
    if (trainings.busy(id)) return c.json({ error: "That voice is training already" }, 409);
    return (await trainings.receive(id, name, offset, body as ReadableStream)) ? c.json({ ok: true }) : c.json({ error: "That part does not fit" }, 416);
  });

  app.post(`/train/:id{${uuid}}/start`, async (c) => {
    const spec = AwayStart.safeParse(await c.req.json().catch(() => null));
    if (!spec.success) return c.json({ error: "That server does not understand these training settings, update Runo on both" }, 400);
    const problem = trainings.start(c.req.param("id"), spec.data);
    return problem ? c.json({ error: problem }, 409) : c.json({ ok: true });
  });

  app.post(`/train/:id{${uuid}}/stop`, (c) => {
    trainings.stop(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get(`/train/:id{${uuid}}/voice`, (c) => {
    const path = trainings.voice(c.req.param("id"));
    if (!path) return c.json({ error: "The voice is not there anymore" }, 404);
    return c.body(Readable.toWeb(createReadStream(path)) as globalThis.ReadableStream, 200, { "content-type": "application/octet-stream", "content-length": String(statSync(path).size) });
  });

  app.delete(`/train/:id{${uuid}}`, async (c) => {
    await trainings.drop(c.req.param("id"));
    return c.json({ ok: true });
  });
}
