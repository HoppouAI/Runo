import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, type WriteStream } from "node:fs";
import { basename, resolve } from "node:path";
import type { EngineState } from "@runo/shared";
import { paths } from "../config";
import type { EventBus } from "../events";

const maxLogBytes = 5 * 1024 * 1024;

function exited(child: ChildProcess, ms: number) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise<boolean>((done) => {
    const timer = setTimeout(() => done(false), ms);
    child.once("exit", () => {
      clearTimeout(timer);
      done(true);
    });
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function runs(pid: number, binary: string) {
  const name = basename(binary).toLowerCase();
  try {
    if (process.platform === "win32") return execFileSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true }).toLowerCase().includes(`"${name}"`);
    return readFileSync(`/proc/${pid}/comm`, "utf8").trim().toLowerCase() === name.slice(0, 15);
  } catch {
    return false;
  }
}

async function clearLeftover(pidFile: string, binary: string) {
  let pid = 0;
  try {
    pid = Number(readFileSync(pidFile, "utf8").trim());
  } catch {
    return false;
  }
  rmSync(pidFile, { force: true });
  if (!pid || pid === process.pid || !runs(pid, binary)) return false;
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    return false;
  }
  for (let i = 0; i < 25 && alive(pid); i++) await wait(200);
  return true;
}

function writePid(pidFile: string, pid: number | undefined) {
  if (!pid) return false;
  try {
    writeFileSync(pidFile, String(pid));
    return true;
  } catch {
    return false;
  }
}

export class LogRing {
  private lines: string[] = [];

  push(line: string) {
    this.lines.push(line);
    if (this.lines.length > 500) this.lines.splice(0, this.lines.length - 500);
  }

  recent() {
    return this.lines;
  }

  clear() {
    this.lines = [];
  }
}

export abstract class ProcessRunner {
  protected child: ChildProcess | null = null;
  protected state: EngineState = "stopped";
  protected message = "";
  private logStream: WriteStream | null = null;
  private partial = "";
  private stopping = false;
  private pending: Promise<void> | null = null;

  constructor(
    protected events: EventBus,
    protected ring: LogRing,
    private readonly logName: string,
    protected readonly label: string,
  ) {}

  protected abstract binary(): string;
  protected abstract args(): string[];
  protected abstract installed(): boolean;
  protected abstract probe(): Promise<boolean>;
  protected onLine(_line: string) {}
  protected afterExit(_crashed: boolean, _reason: string) {}

  isReady() {
    return this.state === "ready";
  }

  private pidFile() {
    return resolve(paths.logs, this.logName.replace(/\.log$/, "") + ".pid");
  }

  isRunning() {
    return this.child !== null;
  }

  tail(lines = 120) {
    return this.ring.recent().slice(-lines).join("\n");
  }

  start(): Promise<void> {
    if (this.pending) return this.pending;
    if (this.child) return Promise.resolve();
    this.pending = this.launch().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async launch() {
    if (!this.installed()) {
      this.setState("missing", `${this.label} is not installed`);
      return;
    }
    this.stopping = false;
    this.setState("starting", `Starting ${this.label}`);
    const args = this.args();
    this.pushLog(`[Runo] ${new Date().toISOString()} starting ${this.label} ${args.join(" ")}`);
    this.partial = "";
    if (await clearLeftover(this.pidFile(), this.binary())) this.pushLog(`[Runo] stopped a ${this.label} left running by an earlier Runo`);
    const child = spawn(this.binary(), args, { cwd: resolve(this.binary(), ".."), env: { ...process.env }, windowsHide: true });
    this.child = child;
    writePid(this.pidFile(), child.pid);
    child.stderr?.on("data", (chunk: Buffer) => this.onOutput(chunk));
    child.stdout?.on("data", (chunk: Buffer) => this.onOutput(chunk));
    child.on("exit", (code) => this.onExit(child, code));
    child.on("error", (err) => {
      this.pushLog(`[Runo] could not start ${this.label}: ${err.message}`);
      this.setState("error", err.message);
      this.child = null;
    });
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline && this.child === child) {
      if (await this.probe().catch(() => false)) {
        this.setState("ready", "");
        return;
      }
      await wait(400);
    }
    if (this.child !== child) return;
    this.pushLog(`[Runo] ${this.label} did not answer in time`);
    await this.stop();
    this.setState("error", `${this.label} did not start in time`);
  }

  async stop() {
    const child = this.child;
    if (!child) return;
    this.stopping = true;
    this.child = null;
    child.kill();
    if (!(await exited(child, 5000))) {
      this.pushLog(`[Runo] ${this.label} did not stop, killing it so it lets go of the GPU`);
      child.kill("SIGKILL");
      await exited(child, 5000);
    }
    this.setState("stopped", "");
    this.afterExit(false, "");
  }

  private onOutput(chunk: Buffer) {
    const lines = (this.partial + chunk.toString("utf8")).split(/\r?\n/);
    this.partial = lines.pop() ?? "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      this.pushLog(line);
      this.onLine(line);
    }
  }

  pushLog(line: string) {
    this.ring.push(line);
    if (!this.logStream) this.openLogFile();
    this.logStream?.write(`${line}\n`);
    this.events.emit({ type: "log", line });
  }

  closeLogFile(): Promise<void> {
    const stream = this.logStream;
    this.logStream = null;
    this.ring.clear();
    if (!stream) return Promise.resolve();
    return new Promise((done) => stream.end(() => done()));
  }

  private openLogFile() {
    if (this.logStream) return;
    const file = resolve(paths.logs, this.logName);
    try {
      if (existsSync(file) && statSync(file).size > maxLogBytes) renameSync(file, `${file}.1`);
      this.logStream = createWriteStream(file, { flags: "a" });
      this.logStream.on("error", () => {
        this.logStream = null;
      });
    } catch {
      this.logStream = null;
    }
  }

  private onExit(child: ChildProcess, code: number | null) {
    if (!this.child || this.child === child) rmSync(this.pidFile(), { force: true });
    if (this.child !== child) return;
    this.child = null;
    if (this.stopping) return;
    const reason = `${this.label} stopped unexpectedly (exit code ${code ?? "unknown"})`;
    this.pushLog(`[Runo] ${new Date().toISOString()} ${reason}`);
    this.setState("error", reason);
    this.afterExit(true, reason);
  }

  protected setState(state: EngineState, message = this.message) {
    this.state = state;
    this.message = message;
  }
}

export interface EngineHost {
  ensure(): Promise<void>;
  url(engine: string): string;
  startEngine(engine: string, args: string[]): Promise<void>;
  stopEngine(engine: string): Promise<void>;
  engineState(engine: string): Promise<{ state: string; message: string }>;
  pushLog(line: string): void;
  tail(lines?: number): string;
}

export abstract class HostedEngine<S> {
  protected state: EngineState = "stopped";
  protected message = "";
  private running = false;
  private gen = 0;
  private crashes = 0;
  private stopping = false;
  private busyCount = 0;
  private pending: Promise<S> | null = null;
  private restartWanted = false;
  onIncident: (kind: string, message: string, detail: string) => void = () => undefined;

  constructor(
    protected events: EventBus,
    protected ring: LogRing,
    protected readonly host: EngineHost,
    protected readonly name: string,
    protected readonly label: string,
  ) {}

  abstract status(): S;
  protected abstract args(): string[];
  protected abstract installed(): boolean;
  protected abstract missingMessage(): string;
  protected abstract probe(): Promise<boolean>;
  protected abstract autoStart(): boolean;
  protected abstract emitStatus(): void;
  protected onLine(_line: string) {}
  protected afterExit() {}

  baseUrl() {
    return this.host.url(this.name);
  }

  recentLogs() {
    return this.ring.recent();
  }

  tail(lines = 120) {
    return this.host.tail(lines);
  }

  isReady() {
    return this.state === "ready" || this.state === "busy";
  }

  isRunning() {
    return this.running;
  }

  isBusy() {
    return this.busyCount > 0;
  }

  setBusy(busy: boolean) {
    this.busyCount = Math.max(0, this.busyCount + (busy ? 1 : -1));
    if (this.state === "ready" && this.busyCount > 0) this.setState("busy");
    else if (this.state === "busy" && this.busyCount === 0) this.setState("ready");
    if (!busy && this.busyCount === 0 && this.restartWanted) void this.applyRestart();
  }

  modelsChanged() {
    this.restartWanted = true;
    void this.applyRestart();
  }

  private async applyRestart(): Promise<void> {
    if (!this.restartWanted) return;
    if (this.pending) {
      await this.pending.catch(() => undefined);
      return this.applyRestart();
    }
    if (!this.running) {
      this.restartWanted = false;
      this.refreshInstallState();
      if (this.state === "stopped" && this.autoStart()) await this.start();
      return;
    }
    if (this.busyCount > 0) return;
    this.restartWanted = false;
    this.log(`new model files found, restarting ${this.label} so it can see them`);
    await this.restart();
  }

  refreshInstallState() {
    if (this.running) return;
    const ok = this.installed();
    this.setState(ok ? "stopped" : "missing", ok ? "" : this.missingMessage());
  }

  start(): Promise<S> {
    if (this.pending) return this.pending;
    if (this.running) return Promise.resolve(this.status());
    this.pending = this.launch().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  restart(): Promise<S> {
    if (this.pending) return this.pending;
    this.setState("starting", `Restarting ${this.label}`);
    this.pending = this.stop()
      .then(() => this.launch())
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  async stop() {
    if (!this.running) return;
    this.stopping = true;
    this.running = false;
    this.gen++;
    await this.host.stopEngine(this.name).catch(() => undefined);
    this.afterExit();
    this.refreshInstallState();
  }

  private async launch(): Promise<S> {
    this.refreshInstallState();
    if (this.state === "missing") return this.status();
    this.stopping = false;
    this.setState("starting", `Starting ${this.label}`);
    const args = this.args();
    const gen = ++this.gen;
    this.log(`${new Date().toISOString()} starting ${this.label} ${args.join(" ")}`);
    this.running = true;
    try {
      await this.host.startEngine(this.name, args);
    } catch (err) {
      return this.failed(gen, err instanceof Error ? err.message : String(err));
    }
    for (;;) {
      if (this.gen !== gen) return this.status();
      const st = await this.host.engineState(this.name).catch(() => ({ state: "unreachable", message: "" }));
      if (this.gen !== gen) return this.status();
      if (st.state === "failed" || st.state === "stopped" || st.state === "unreachable") return this.failed(gen, st.message || `${this.label} did not start, see the log`);
      if (st.state === "running" && (await this.probe().catch(() => false))) {
        this.crashes = 0;
        this.setState(this.busyCount > 0 ? "busy" : "ready", "");
        return this.status();
      }
      await wait(400);
    }
  }

  private failed(gen: number, reason: string) {
    if (this.gen !== gen) return this.status();
    this.running = false;
    this.log(reason);
    this.onIncident("start failed", reason, this.tail());
    this.afterExit();
    this.setState("error", reason);
    return this.status();
  }

  hostGone(reason: string) {
    if (!this.running) return;
    this.running = false;
    this.gen++;
    this.afterExit();
    if (this.stopping) return this.refreshInstallState();
    this.crashes += 1;
    this.onIncident("crash", reason, this.tail());
    this.setState("error", reason);
    this.events.toast("error", `${reason}. The full log is in data/logs/runo.log`);
    if (this.crashes <= 2 && this.autoStart()) setTimeout(() => void this.start(), 2000 * this.crashes);
  }

  hostLine(line: string) {
    if (this.running) this.onLine(line);
  }

  protected log(line: string) {
    this.host.pushLog(`[Runo] ${line}`);
  }

  protected setState(state: EngineState, message = this.message) {
    const changed = state !== this.state || message !== this.message;
    this.state = state;
    this.message = message;
    if (changed) this.emitStatus();
  }
}
