import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { venvPython } from "../../setup/python-env";

const script = resolve(import.meta.dirname, "../../../python/vst_host.py");
const startMs = 60_000;

export type HostNews = Record<string, unknown> & { ok?: boolean; error?: string };

export class PluginProcess {
  private child: ChildProcessWithoutNullStreams;
  private queue: HostNews[] = [];
  private waiting: ((news: HostNews) => void) | null = null;
  private noise = "";
  dead = "";

  constructor() {
    this.child = spawn(venvPython(), ["-u", script], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.child.stderr.on("data", (d: Buffer) => (this.noise = (this.noise + d.toString("utf8")).slice(-2000)));
    this.child.stdin.on("error", () => undefined);
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      try {
        this.tell(JSON.parse(line) as HostNews);
      } catch {
        return;
      }
    });
    this.child.on("error", (err) => this.end(`The plugin host could not start: ${err.message}`));
    this.child.on("close", () => this.end("The plugin crashed"));
  }

  private end(why: string) {
    if (this.dead) return;
    this.dead = why;
    if (this.noise.trim() && why === "The plugin crashed") console.error(`studio plugin host stopped\n${this.noise.trim()}`);
    this.tell({ ok: false, error: why });
  }

  private tell(news: HostNews) {
    const { waiting } = this;
    if (!waiting) return void this.queue.push(news);
    this.waiting = null;
    waiting(news);
  }

  next(maxMs = 0): Promise<HostNews> {
    const ready = this.queue.shift();
    if (ready) return Promise.resolve(ready);
    if (this.dead) return Promise.resolve({ ok: false, error: this.dead });
    return new Promise((done) => {
      const timer = maxMs ? setTimeout(() => this.stop("The plugin took too long"), maxMs) : null;
      this.waiting = (news) => {
        if (timer) clearTimeout(timer);
        done(news);
      };
    });
  }

  send(spec: object | null) {
    if (!this.dead) this.child.stdin.write(`${spec ? JSON.stringify(spec) : "close"}\n`);
  }

  stop(why = "Stopped") {
    this.end(why);
    this.child.kill("SIGKILL");
  }

  hello() {
    return this.next(startMs);
  }
}

const idleMs = 10 * 60 * 1000;
const patienceMs = 1500;
const unwanted = "That is not needed anymore";

export class PluginHost {
  private process: PluginProcess | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private idle: NodeJS.Timeout | null = null;

  stop() {
    this.process?.stop();
  }

  ask<T extends object>(spec: object, maxMs: number, signal?: AbortSignal): Promise<T> {
    const job = this.chain.then(async () => {
      if (signal?.aborted) throw new Error(unwanted);
      if (this.idle) clearTimeout(this.idle);
      try {
        if (!this.process || this.process.dead) {
          this.process = new PluginProcess();
          const hello = await this.process.hello();
          if (!hello.ready) throw new Error(hello.error || "The plugin host did not start");
        }
        const { process } = this;
        const giveUp = () => {
          const timer = setTimeout(() => busy && process.stop(unwanted), patienceMs);
          timer.unref();
        };
        let busy = true;
        signal?.addEventListener("abort", giveUp, { once: true });
        process.send(spec);
        const reply = await process.next(maxMs).finally(() => {
          busy = false;
          signal?.removeEventListener("abort", giveUp);
        });
        if (!reply.ok) throw new Error(reply.error || "The plugin did not work");
        return reply as T;
      } finally {
        this.idle = setTimeout(() => this.process?.stop(), idleMs);
        this.idle.unref();
      }
    });
    this.chain = job.catch(() => undefined);
    return job;
  }
}
