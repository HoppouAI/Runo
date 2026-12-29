import { createWriteStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { VoiceKind, VoicePreset, VoiceTrainSettings } from "@runo/shared";
import { z } from "zod";
import type { TrainRequest } from "../db/repos/voice-trainings";
import { EngineError, UnreachableError } from "../engine/client";
import { askServer, type ServerAccess } from "../engine/server-access";
import { TrainerFailure, type Trainer, type TrainEvent, type TrainResult } from "./run";

export const AwayStart = z.object({ name: z.string().trim().min(1).max(80), kind: VoiceKind.default("hsvc"), preset: VoicePreset, settings: VoiceTrainSettings, further: z.boolean(), speaker: z.number().int().min(0).max(1000) });
export type AwayStart = z.output<typeof AwayStart>;
export type AwayState = { state: "none" | "running" | "ended"; files: Record<string, number>; events: TrainEvent[]; next: number; result: TrainResult | null; error: { code: string; message: string } | null };

export const awayPart = 16 * 1024 * 1024;
const giveUpMs = 20 * 60 * 1000;
const mostStarts = 4;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const passing = (err: unknown) => err instanceof UnreachableError || (err instanceof EngineError && err.status >= 500);

export const dropAway = (to: ServerAccess, id: string) => askServer(to, "DELETE", `/train/${id}`, null, AbortSignal.timeout(20000)).then(
  () => undefined,
  () => undefined,
);

export class AwayRun implements Trainer {
  private left = new AbortController();
  private stopping = false;
  private told = false;
  private report: (event: TrainEvent) => void = () => undefined;

  constructor(
    private to: () => ServerAccess,
    private id: string,
  ) {}

  stop() {
    this.stopping = true;
  }

  kill() {
    this.left.abort();
  }

  async start(request: TrainRequest, folder: string, onEvent: (event: TrainEvent) => void): Promise<TrainResult> {
    this.report = onEvent;
    const { kind, preset, settings, name, base } = request;
    const spec = JSON.stringify({ name, kind, preset, settings, further: !!base, speaker: base?.speaker ?? 0 } satisfies AwayStart);
    let from = 0;
    let starts = 0;
    for (;;) {
      const now = await this.json(`?from=${from}`);
      const fresh = starts === 0 && now.state === "ended" && now.result?.status !== "finished" && now.result?.status !== "stopped_early";
      if (now.state === "none" || fresh) {
        if (starts++ >= mostStarts) throw new TrainerFailure("gone", `${this.to().name} kept losing the training`);
        await this.send(folder, now.files);
        await this.begin(spec);
        from = 0;
        this.told = false;
        continue;
      }
      starts ||= 1;
      for (const event of now.events) onEvent(event);
      from = now.next;
      if (now.state === "ended") {
        if (now.error) throw new TrainerFailure(now.error.code, now.error.message);
        if (!now.result) throw new TrainerFailure("gone", "The trainer closed before it was done");
        return now.result.voice_pth ? { ...now.result, voice_pth: await this.voice(folder) } : now.result;
      }
      if (this.stopping && !this.told) {
        await this.ask("POST", "/stop");
        this.told = true;
      }
      await pause(1000);
    }
  }

  private async begin(spec: string) {
    for (;;) {
      if (this.stopping) throw new TrainerFailure("stopped", "Stopped before it started");
      try {
        await this.ask("POST", "/start", spec);
        return;
      } catch (err) {
        if (!(err instanceof EngineError) || err.status !== 409) throw err;
        this.report({ event: "waiting", message: `Waiting for ${this.to().name} to finish another voice` });
        await pause(5000);
      }
    }
  }

  private async json(path: string) {
    return (await (await this.ask("GET", path)).json()) as AwayState;
  }

  private async ask(method: string, path: string, body?: string | Buffer, limitMs = 120_000): Promise<Response> {
    const began = Date.now();
    for (let tries = 0; ; tries++) {
      if (this.left.signal.aborted) throw new TrainerFailure("left", "Stopped");
      const to = this.to();
      try {
        return await askServer(to, method, `/train/${this.id}${path}`, body, AbortSignal.any([this.left.signal, AbortSignal.timeout(limitMs)]));
      } catch (err) {
        if (this.left.signal.aborted) throw new TrainerFailure("left", "Stopped");
        if (err instanceof EngineError && err.status === 401) throw new TrainerFailure("server_key", `${to.name} turned down the key, check it under Servers in Settings`);
        if (err instanceof EngineError && err.status === 404) throw new TrainerFailure("server_old", `Runo on ${to.name} is too old to train voices, update it`);
        if (err instanceof EngineError && !passing(err)) throw err;
        if (Date.now() - began > giveUpMs || (this.stopping && tries > 5)) throw new TrainerFailure("server_gone", `${to.name} is not reachable, go on once it is back`);
        if (tries === 1) this.report({ event: "waiting", message: `${to.name} does not answer, trying again. It keeps training if it is only the connection` });
        await pause(Math.min(10_000, 1000 * 2 ** tries));
      }
    }
  }

  private async send(folder: string, there: Record<string, number>) {
    const audio = resolve(folder, "audio");
    const base = resolve(folder, "base.gguf");
    const files = [...readdirSync(audio).filter((n) => n.endsWith(".flac") && !n.endsWith(".part.flac")).map((name) => ({ name, path: resolve(audio, name) })), ...(existsSync(base) ? [{ name: "base.gguf", path: base }] : [])].map((f) => ({ ...f, size: statSync(f.path).size }));
    const total = files.reduce((n, f) => n + f.size, 0);
    let sent = 0;
    for (const f of files) {
      const have = Math.min(there[f.name] ?? 0, f.size);
      const handle = await open(f.path, "r");
      try {
        for (let at = have === f.size && (there[f.name] ?? 0) === f.size ? f.size : 0; at < f.size; ) {
          if (this.stopping) throw new TrainerFailure("stopped", "Stopped before it started");
          const part = Buffer.alloc(Math.min(awayPart, f.size - at));
          await handle.read(part, 0, part.length, at);
          await this.ask("PUT", `/files/${f.name}?offset=${at}`, part);
          at += part.length;
          this.report({ event: "progress", stage: "send", step: sent + at, total, percent: ((sent + at) / total) * 100 });
        }
      } finally {
        await handle.close();
      }
      sent += f.size;
    }
  }

  private async voice(folder: string) {
    const path = resolve(folder, "work", "voice.pth");
    mkdirSync(resolve(path, ".."), { recursive: true });
    const res = await this.ask("GET", "/voice", undefined, giveUpMs);
    if (!res.body) throw new TrainerFailure("gone", "The voice did not arrive");
    await pipeline(Readable.fromWeb(res.body as ReadableStream), createWriteStream(path));
    if (statSync(path).size !== Number(res.headers.get("content-length") ?? statSync(path).size)) throw new TrainerFailure("gone", "The voice did not arrive in one piece");
    return path;
  }
}
