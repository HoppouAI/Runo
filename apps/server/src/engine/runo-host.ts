import { config, paths } from "../config";
import type { EventBus } from "../events";
import { runoBinary, runoInstalled, unifiedEngines } from "../setup/runo-manifest";
import { EngineProcess, type EngineHost, type LogRing } from "./process";

type RunoEngines = { engines: { name: string; state: string; message: string }[] };
type Hosted = { hostLine(line: string): void; hostGone(reason: string): void };

export class RunoHost extends EngineProcess<{ state: string; message: string }> implements EngineHost {
  private readonly hostedEngines: Hosted[] = [];

  constructor(events: EventBus, ring: LogRing) {
    super(events, ring, "runo.log", "runo-server");
    this.refreshInstallState();
  }

  attach(engine: Hosted) {
    this.hostedEngines.push(engine);
  }

  active() {
    return unifiedEngines();
  }

  base() {
    return `http://127.0.0.1:${config.runoPort}`;
  }

  url(engine: string) {
    return `${this.base()}/${engine}`;
  }

  status() {
    return { state: this.state, message: this.message };
  }

  async startEngine(engine: string, args: string[]) {
    await this.start();
    if (!this.isReady()) throw new Error(this.message || "runo-server did not start, see data/logs/runo.log");
    const res = await fetch(`${this.base()}/engines/${engine}/restart`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ args }) });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `runo-server answered ${res.status}`);
  }

  async stopEngine(engine: string) {
    if (!this.isReady()) return;
    await fetch(`${this.base()}/engines/${engine}/stop`, { method: "POST", signal: AbortSignal.timeout(60000) });
  }

  async engineState(engine: string) {
    if (!this.isRunning()) return { state: "unreachable", message: "runo-server is not running" };
    const res = await fetch(`${this.base()}/engines`, { signal: AbortSignal.timeout(5000) });
    const body = (await res.json()) as RunoEngines;
    return body.engines.find((e) => e.name === engine) ?? { state: "unreachable", message: `runo-server has no ${engine} engine` };
  }

  protected binary() {
    return runoBinary();
  }

  protected cwd() {
    return paths.runoEngine;
  }

  protected args() {
    return ["--host", "127.0.0.1", "--port", String(config.runoPort)];
  }

  protected env() {
    return { ...process.env };
  }

  protected installed() {
    return runoInstalled();
  }

  protected missingMessage() {
    return "runo-server is not installed";
  }

  protected async probe() {
    const res = await fetch(`${this.base()}/health`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  }

  protected autoStart() {
    return false;
  }

  protected emitStatus() {}

  protected onLine(line: string) {
    for (const e of this.hostedEngines) e.hostLine(line);
  }

  protected afterExit() {
    const reason = this.message && this.state === "error" ? this.message : "runo-server stopped unexpectedly";
    for (const e of this.hostedEngines) e.hostGone(reason);
  }
}
