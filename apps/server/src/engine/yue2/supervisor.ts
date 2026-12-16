import { yue2TranscriberFile, type Yue2Status } from "@runo/shared";
import { config, paths } from "../../config";
import type { EventBus } from "../../events";
import type { SettingsRepo } from "../../db/repos/settings";
import { yue2Binary, yue2Installed, yue2ModelDirs, yue2Ready } from "../../setup/yue2-manifest";
import { EngineProcess, type LogRing } from "../process";
import { StreamCache } from "./streams";
import { Yue2Client } from "./client";

export class Yue2Supervisor extends EngineProcess<Yue2Status> {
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
    private settings: SettingsRepo,
  ) {
    super(events, ring, "yue2.log", "YuE2", "[YuE2] ");
    this.hostName = "yue2";
    this.client = new Yue2Client(
      () => (this.host?.active() ? this.host.url("yue2") : `http://127.0.0.1:${config.yue2Port}`),
      () => yue2TranscriberFile(this.settings.get().yue2.transcriber, yue2Installed()),
    );
    this.refreshInstallState();
  }

  status(): Yue2Status {
    return {
      state: this.state,
      message: this.message,
      port: config.yue2Port,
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

  protected binary() {
    return yue2Binary();
  }

  protected cwd() {
    return paths.yue2Engine;
  }

  protected args() {
    const args = ["--host", "127.0.0.1", "--port", String(config.yue2Port), ...yue2ModelDirs().flatMap((dir) => ["--models", dir])];
    const yue2 = this.settings.get().yue2;
    if (yue2.kvQ8) args.push("--kv-type", "q8_0");
    if (this.settings.get().modelMemory === "all") args.push("--keep-loaded");
    if (this.host?.active()) {
      if (this.settings.get().backend === "cpu") args.push("--device", "CPU");
      else if (config.yue2Gpu) args.push("--gpu", config.yue2Gpu);
    }
    return args;
  }

  protected env() {
    const env = { ...process.env };
    if (this.settings.get().backend === "cpu") env.YUE2_DEVICE = "cpu";
    else delete env.YUE2_DEVICE;
    if (config.yue2Gpu) env.CUDA_VISIBLE_DEVICES = config.yue2Gpu;
    return env;
  }

  protected installed() {
    return yue2Ready();
  }

  protected missingMessage() {
    return "YuE2 is not installed, its engine and models go in the yue2 folders under bin and models";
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
