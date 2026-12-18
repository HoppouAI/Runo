import { yue2TranscriberFile, type Yue2Status } from "@runo/shared";
import { config } from "../../config";
import { deviceArgs } from "../devices";
import type { EventBus } from "../../events";
import type { SettingsRepo } from "../../db/repos/settings";
import { yue2HelpersReady, yue2Installed, yue2ModelDirs, yue2Ready } from "../../setup/yue2-manifest";
import { HostedEngine, type EngineHost, type LogRing } from "../process";
import { StreamCache } from "./streams";
import { Yue2Client } from "./client";

export class Yue2Supervisor extends HostedEngine<Yue2Status> {
  readonly client: Yue2Client;
  readonly streams = new StreamCache();
  private device = "";
  private loaded: Yue2Status["loaded"] = { lm: "", vae: false, transcriber: false };
  private batch = 1;

  maxBatch() {
    return this.batch;
  }

  constructor(
    events: EventBus,
    ring: LogRing,
    host: EngineHost,
    private settings: SettingsRepo,
  ) {
    super(events, ring, host, "yue2", "YuE2");
    this.client = new Yue2Client(
      () => this.baseUrl(),
      () => yue2TranscriberFile(this.settings.get().yue2.transcriber, yue2Installed()),
    );
    this.refreshInstallState();
  }

  status(): Yue2Status {
    return {
      state: this.state,
      message: this.message,
      port: config.runoPort,
      device: this.device,
      installed: yue2Installed(),
      loaded: this.loaded,
    };
  }

  async refreshLoaded() {
    if (!this.isReady()) return;
    try {
      const props = await this.client.props();
      this.loaded = props.loaded;
      this.emitStatus();
    } catch {
      return;
    }
  }

  protected args() {
    const args = yue2ModelDirs().flatMap((dir) => ["--models", dir]);
    const yue2 = this.settings.get().yue2;
    if (yue2.kvQ8) args.push("--kv-type", "q8_0");
    const s = this.settings.get();
    if (s.modelMemory === "all") args.push("--keep-loaded");
    if (s.idleUnload && s.modelMemory !== "unload") args.push("--idle-unload", String(s.idleUnload * 60));
    if (s.preload.includes("yue2")) args.push("--preload");
    const picked = deviceArgs(s, true);
    if (picked.length) args.push(...picked);
    else if (config.yue2Gpu && s.backend !== "cpu") args.push("--gpu", config.yue2Gpu);
    return args;
  }

  protected installed() {
    return yue2Ready() || yue2HelpersReady();
  }

  protected missingMessage() {
    return "YuE2 is not installed yet, add it from Setup";
  }

  protected async probe() {
    if (!(await this.client.health())) return false;
    const props = await this.client.props();
    this.device = props.devices.find((d) => d.type === "gpu")?.name ?? props.devices[0]?.name ?? "";
    this.loaded = props.loaded;
    this.batch = props.max_batch;
    return true;
  }

  protected autoStart() {
    return false;
  }

  protected emitStatus() {
    this.events.emit({ type: "yue2", status: this.status() });
  }

  protected afterExit() {
    this.loaded = { lm: "", vae: false, transcriber: false };
    this.device = "";
    this.batch = 1;
  }
}
