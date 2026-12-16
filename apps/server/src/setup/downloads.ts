import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { dirname } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { DownloadItem } from "@runo/shared";
import type { EventBus } from "../events";
import { fetchRanges, RangesUnsupported } from "./fetch-ranges";

export class Downloader {
  private queue: DownloadItem[] = [];
  private running = false;
  private abort: AbortController | null = null;

  constructor(
    private events: EventBus,
    private onModelDone: () => void = () => undefined,
  ) {}

  items() {
    return this.queue;
  }

  active() {
    return this.running;
  }

  enqueue(items: DownloadItem[]) {
    const known = new Set(this.queue.map((i) => i.id));
    for (const it of items) {
      if (known.has(it.id)) continue;
      this.queue.push(it);
    }
    if (!this.running) void this.run();
  }

  cancel() {
    this.abort?.abort();
    for (const it of this.queue) if (it.state === "pending") this.update(it, { state: "skipped" });
  }

  retry() {
    for (const it of this.queue) if (it.state === "error" || it.state === "skipped") this.update(it, { state: "pending", error: "" });
    if (!this.running) void this.run();
  }

  clearFinished() {
    this.queue = this.queue.filter((i) => i.state === "pending" || i.state === "downloading");
  }

  private update(it: DownloadItem, patch: Partial<DownloadItem>) {
    Object.assign(it, patch);
    this.events.emit({ type: "download", item: { ...it } });
  }

  private async run() {
    this.running = true;
    try {
      for (;;) {
        const next = this.queue.find((i) => i.state === "pending");
        if (!next) break;
        this.abort = new AbortController();
        await this.download(next, this.abort.signal);
      }
    } finally {
      this.running = false;
      this.abort = null;
    }
  }

  private async download(it: DownloadItem, signal: AbortSignal) {
    mkdirSync(dirname(it.dest), { recursive: true });
    const part = `${it.dest}.part`;
    try {
      const remote = await this.remoteSize(it.url, signal);
      if (remote > 0) it.bytes = remote;
      if (existsSync(it.dest) && (remote === 0 || statSync(it.dest).size === remote)) {
        this.update(it, { state: "done", received: it.bytes });
        return;
      }
      this.update(it, { state: "downloading", received: 0 });
      let lastEmit = 0;
      const report = (received: number) => {
        const now = Date.now();
        if (now - lastEmit > 250) {
          lastEmit = now;
          this.update(it, { received });
        }
      };
      if (remote > 0) {
        try {
          await fetchRanges(it.url, part, remote, signal, report);
        } catch (err) {
          if (!(err instanceof RangesUnsupported)) throw err;
          if (existsSync(part)) unlinkSync(part);
          await this.fetchWhole(it, part, remote, signal, report);
        }
      } else {
        await this.fetchWhole(it, part, remote, signal, report);
      }
      if (remote > 0 && statSync(part).size !== remote) throw new Error("size mismatch after download");
      if (existsSync(it.dest)) unlinkSync(it.dest);
      renameSync(part, it.dest);
      this.update(it, { state: "done", received: statSync(it.dest).size, bytes: statSync(it.dest).size });
      if (it.id.startsWith("model:") || it.id.startsWith("lora:")) this.onModelDone();
    } catch (err) {
      const message = signal.aborted ? "cancelled" : err instanceof Error ? err.message : String(err);
      this.update(it, { state: signal.aborted ? "skipped" : "error", error: message });
    }
  }

  private async fetchWhole(it: DownloadItem, part: string, remote: number, signal: AbortSignal, report: (received: number) => void) {
    const have = existsSync(part) ? statSync(part).size : 0;
    const resume = have > 0 && have < remote;
    const res = await fetch(it.url, {
      signal,
      redirect: "follow",
      headers: resume ? { range: `bytes=${have}-` } : {},
    });
    if (!res.ok || !res.body) throw new Error(`http ${res.status}`);
    const append = res.status === 206;
    if (!append && existsSync(part)) unlinkSync(part);
    let received = append ? have : 0;
    const progress = new TransformStreamCounter((n) => {
      received += n;
      report(received);
    });
    await pipeline(Readable.fromWeb(res.body as never), progress, createWriteStream(part, { flags: append ? "a" : "w" }));
  }

  private async remoteSize(url: string, signal: AbortSignal) {
    try {
      const res = await fetch(url, { method: "HEAD", signal, redirect: "follow" });
      return Number(res.headers.get("content-length") ?? 0);
    } catch {
      return 0;
    }
  }
}

class TransformStreamCounter extends Transform {
  constructor(private onChunk: (bytes: number) => void) {
    super();
  }
  override _transform(chunk: Buffer, _enc: BufferEncoding, cb: (error?: Error | null, data?: Buffer) => void) {
    this.onChunk(chunk.length);
    cb(null, chunk);
  }
}
