import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, rename, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { paths } from "../config";
import { helperCommand } from "../setup/python-env";
import { toFloatWavFile } from "./ffmpeg";

const script = resolve(import.meta.dirname, "../../python/match_master.py");
const keepMs = 2 * 60 * 60 * 1000;
const idleMs = 10 * 60 * 1000;
const rate = 44100;
const running = new Map<string, Promise<string>>();

export class MatchError extends Error {}

export const matchedPath = (songId: string, referenceId: string) => resolve(paths.masterCache, `match-${songId}-${referenceId}.wav`);

type Reply = { ready?: boolean; ok?: boolean; error?: string };

class Worker {
  private child: ChildProcessWithoutNullStreams | null = null;
  private waiting: ((r: Reply) => void)[] = [];
  private chain: Promise<unknown> = Promise.resolve();
  private idle: NodeJS.Timeout | null = null;
  private stderr = "";

  private async start() {
    const helper = await helperCommand(script);
    if (!helper) throw new MatchError("The Python helpers are not installed. Run setup again from Settings and it downloads them.");
    const child = spawn(helper.cmd, helper.args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    this.stderr = "";
    child.stderr.on("data", (d: Buffer) => (this.stderr = (this.stderr + d.toString("utf8")).slice(-2000)));
    createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        this.waiting.shift()?.(JSON.parse(line) as Reply);
      } catch {
        return;
      }
    });
    const fail = (message: string) => {
      if (this.child === child) this.child = null;
      for (const w of this.waiting.splice(0)) w({ ok: false, error: message });
    };
    child.on("error", (e) => fail(`Could not start the Python helper: ${e.message}`));
    child.on("close", () => fail(this.stderr.trim().split("\n").slice(-3).join("\n") || "The matching helper stopped"));
    this.child = child;
    return this.next();
  }

  private next() {
    return new Promise<Reply>((done) => this.waiting.push(done));
  }

  private async ask(spec: object) {
    if (!this.child) {
      const hello = await this.start();
      if (!hello.ready) throw new MatchError(hello.error || "The matching helper did not start");
    }
    const reply = this.next();
    this.child!.stdin.write(`${JSON.stringify(spec)}\n`);
    return reply;
  }

  run(spec: object) {
    const job = this.chain.then(async () => {
      if (this.idle) clearTimeout(this.idle);
      try {
        const reply = await this.ask(spec);
        if (!reply.ok) throw new MatchError(reply.error || "Matching failed");
      } finally {
        this.idle = setTimeout(() => this.child?.kill(), idleMs);
        this.idle.unref();
      }
    });
    this.chain = job.catch(() => undefined);
    return job;
  }
}

const worker = new Worker();

async function sweep() {
  const now = Date.now();
  for (const name of await readdir(paths.masterCache).catch(() => [] as string[])) {
    const file = resolve(paths.masterCache, name);
    const info = await stat(file).catch(() => null);
    if (info && now - info.mtimeMs > keepMs) await rm(file, { force: true });
  }
}

async function build(sourcePath: string, referencePath: string, dest: string) {
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const target = resolve(paths.tmp, `match-target-${tag}.wav`);
  const reference = resolve(paths.tmp, `match-ref-${tag}.wav`);
  const out = resolve(paths.tmp, `match-out-${tag}.wav`);
  try {
    await Promise.all([toFloatWavFile(sourcePath, target, undefined, rate), toFloatWavFile(referencePath, reference, undefined, rate)]);
    await worker.run({ target, reference, out });
    await rename(out, dest);
    return dest;
  } finally {
    await Promise.all([target, reference, out].map((p) => rm(p, { force: true })));
  }
}

export function matchSong(songId: string, sourcePath: string, referenceId: string, referencePath: string) {
  const dest = matchedPath(songId, referenceId);
  if (existsSync(dest)) return Promise.resolve(dest);
  const key = `${songId}:${referenceId}`;
  const pending = running.get(key);
  if (pending) return pending;
  void sweep();
  const job = build(sourcePath, referencePath, dest).finally(() => running.delete(key));
  running.set(key, job);
  return job;
}
