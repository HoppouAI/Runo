import { config } from "../config";
import type { EventBus } from "../events";
import type { SettingsRepo } from "../db/repos/settings";
import { runoBinary, runoInstalled } from "../setup/runo-manifest";
import { ProcessRunner, type EngineHost, type LogRing } from "./process";

type RunoEngines = { engines: { name: string; state: string; message: string }[] };
type Hosted = { hostLine(line: string): void; hostGone(reason: string): void; stop(): Promise<void> };

export class RunoHost extends ProcessRunner implements EngineHost {
  private readonly hosted: Hosted[] = [];

  constructor(
    events: EventBus,
    ring: LogRing,
    private settings: SettingsRepo,
  ) {
    super(events, ring, "runo.log", "runo-server");
  }

  attach(engine: Hosted) {
    this.hosted.push(engine);
  }

  base() {
    return `http://127.0.0.1:${config.runoPort}`;
  }

  url(engine: string) {
    return `${this.base()}/${engine}`;
  }

  async ensure() {
    await this.start();
    if (!this.isReady()) throw new Error(this.message || "runo-server did not start, see data/logs/runo.log");
  }

  async startEngine(engine: string, args: string[]) {
    await this.ensure();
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

  async freeMemory() {
    if (!this.isReady()) return { freed_mb: 0, free_mb: 0 };
    const res = await fetch(`${this.base()}/memory/free`, { method: "POST", signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`runo-server answered ${res.status}`);
    return (await res.json()) as { freed_mb: number; free_mb: number };
  }

  async restartAll() {
    for (const e of this.hosted) await e.stop();
    await this.stop();
  }

  info() {
    return { state: this.installed() ? this.state : "missing", message: this.message, port: config.runoPort, backend: this.settings.get().backend };
  }

  protected binary() {
    return runoBinary();
  }

  protected args() {
    return ["--host", "127.0.0.1", "--port", String(config.runoPort), "--backend", this.settings.get().backend];
  }

  protected installed() {
    return runoInstalled();
  }

  protected async probe() {
    const res = await fetch(`${this.base()}/health`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  }

  protected onLine(line: string) {
    for (const e of this.hosted) e.hostLine(line);
  }

  protected afterExit(crashed: boolean, reason: string) {
    if (crashed) for (const e of this.hosted) e.hostGone(reason);
  }
}
