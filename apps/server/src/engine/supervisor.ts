import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync, renameSync, statSync, type WriteStream } from "node:fs";
import { resolve } from "node:path";
import type { EngineState, EngineStatus, GpuBackend, Settings } from "@opensuno/shared";
import { config, paths } from "../config";
import type { EventBus } from "../events";
import type { SettingsRepo } from "../db/repos/settings";
import { coreModelsInstalled, engineInstalled, installedLmSizes, installedTiers } from "../setup/manifest";
import { AceClient } from "./client";
import type { ProgressTracker } from "./progress";

const backendEnv: Record<GpuBackend, string | undefined> = {
  auto: undefined,
  cuda: "CUDA0",
  vulkan: "Vulkan0",
  cpu: "CPU",
};

const emptyModels = () => ({ lm: [], embedding: [], dit: [], vae: [] });
const logFile = () => resolve(paths.logs, "engine.log");
const maxLogBytes = 5 * 1024 * 1024;

export class EngineSupervisor {
  readonly client: AceClient;
  private child: ChildProcess | null = null;
  private state: EngineState = "stopped";
  private message = "";
  private models: EngineStatus["models"] = emptyModels();
  private adapters: string[] = [];
  private logs: string[] = [];
  private logStream: WriteStream | null = null;
  private crashes = 0;
  private stopping = false;
  private busyCount = 0;
  private pending: Promise<EngineStatus> | null = null;
  private restartWanted = false;

  constructor(
    private events: EventBus,
    private settings: SettingsRepo,
    private progress: ProgressTracker,
  ) {
    this.client = new AceClient(`http://127.0.0.1:${config.enginePort}`);
    this.refreshInstallState();
  }

  status(): EngineStatus {
    return {
      state: this.state,
      message: this.message,
      port: config.enginePort,
      backend: this.settings.get().backend,
      models: this.models,
      adapters: this.adapters,
      installedTiers: installedTiers(),
      installedLm: installedLmSizes(),
    };
  }

  recentLogs() {
    return this.logs;
  }

  isReady() {
    return this.state === "ready" || this.state === "busy";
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
    if (!this.child) {
      this.restartWanted = false;
      this.refreshInstallState();
      if (this.state === "stopped" && this.settings.get().autoStartEngine) await this.start();
      return;
    }
    if (this.busyCount > 0) return;
    this.restartWanted = false;
    this.pushLog("[OpenSuno] new model files found, restarting the engine so it can see them");
    await this.restart();
  }

  refreshInstallState() {
    if (this.child) return;
    const installed = engineInstalled() && coreModelsInstalled() && installedTiers().length > 0;
    this.setState(installed ? "stopped" : "missing", installed ? "" : "Engine or models are not installed yet");
  }

  start(): Promise<EngineStatus> {
    if (this.pending) return this.pending;
    if (this.child) return Promise.resolve(this.status());
    this.pending = this.launch().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  restart(): Promise<EngineStatus> {
    if (this.pending) return this.pending;
    this.setState("starting", "Restarting the engine");
    this.pending = this.stop()
      .then(() => this.launch())
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  private async launch(): Promise<EngineStatus> {
    this.refreshInstallState();
    if (this.state === "missing") return this.status();
    const settings = this.settings.get();
    this.stopping = false;
    this.setState("starting", "Starting the engine");
    const args = this.buildArgs(settings);
    const env = { ...process.env };
    const forced = backendEnv[settings.backend];
    if (forced) env.GGML_BACKEND = forced;
    else delete env.GGML_BACKEND;
    this.openLogFile();
    this.pushLog(`[OpenSuno] ${new Date().toISOString()} starting ace-server ${args.join(" ")}${forced ? ` (GGML_BACKEND=${forced})` : ""}`);
    const child = spawn(resolve(paths.engine, "ace-server.exe"), args, { cwd: paths.engine, env, windowsHide: true });
    this.child = child;
    child.stderr?.on("data", (chunk: Buffer) => this.onOutput(chunk));
    child.stdout?.on("data", (chunk: Buffer) => this.onOutput(chunk));
    child.on("exit", (code) => this.onExit(child, code));
    child.on("error", (err) => {
      this.pushLog(`[OpenSuno] spawn failed: ${err.message}`);
      this.setState("error", err.message);
      this.child = null;
    });
    await this.waitReady(child);
    return this.status();
  }

  async stop() {
    const child = this.child;
    if (!child) return;
    this.stopping = true;
    this.child = null;
    child.kill();
    await new Promise<void>((done) => {
      const timer = setTimeout(() => done(), 3000);
      child.once("exit", () => {
        clearTimeout(timer);
        done();
      });
    });
    this.refreshInstallState();
  }

  private buildArgs(settings: Settings) {
    const args = ["--host", "127.0.0.1", "--port", String(config.enginePort), "--models", config.modelsDir, "--adapters", config.adaptersDir, "--max-batch", "1"];
    if (settings.keepLoaded) args.push("--keep-loaded");
    return args;
  }

  private async waitReady(child: ChildProcess) {
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      if (this.child !== child) return;
      try {
        if (await this.client.health()) {
          const props = await this.client.props();
          this.models = props.models;
          this.adapters = props.adapters;
          this.crashes = 0;
          this.setState(this.busyCount > 0 ? "busy" : "ready", "");
          return;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    this.pushLog("[OpenSuno] engine did not answer in time");
    await this.stop();
    this.setState("error", "The engine did not start in time");
  }

  private onOutput(chunk: Buffer) {
    for (const raw of chunk.toString("utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      this.pushLog(line);
      this.progress.parseLine(line);
    }
  }

  private pushLog(line: string) {
    this.logs.push(line);
    if (this.logs.length > 500) this.logs.splice(0, this.logs.length - 500);
    if (!this.logStream) this.openLogFile();
    this.logStream?.write(`${line}\n`);
    this.events.emit({ type: "log", line });
  }

  closeLogFile(): Promise<void> {
    const stream = this.logStream;
    this.logStream = null;
    this.logs = [];
    if (!stream) return Promise.resolve();
    return new Promise((resolve) => stream.end(() => resolve()));
  }

  private openLogFile() {
    if (this.logStream) return;
    const file = logFile();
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
    if (this.child !== child) return;
    this.child = null;
    if (this.stopping) {
      this.refreshInstallState();
      return;
    }
    this.crashes += 1;
    const reason = `The engine stopped unexpectedly (exit code ${code ?? "unknown"})`;
    this.pushLog(`[OpenSuno] ${new Date().toISOString()} ${reason}`);
    this.setState("error", reason);
    this.events.toast("error", `${reason}. The full log is in data/logs/engine.log`);
    if (this.crashes <= 2 && this.settings.get().autoStartEngine) {
      setTimeout(() => void this.start(), 2000 * this.crashes);
    }
  }

  private setState(state: EngineState, message = this.message) {
    const changed = state !== this.state || message !== this.message;
    this.state = state;
    this.message = message;
    if (changed) this.events.emit({ type: "engine", status: this.status() });
  }
}
