import { FlashLmPrecision, flashLmFile, flashTriggered, type FlashLmModel, type FlashStatus } from "@runo/shared";
import { config, paths } from "../../config";
import type { SettingsRepo } from "../../db/repos/settings";
import type { EventBus } from "../../events";
import { flashBinary, flashInstalled, flashInstalledLm, flashReady } from "../../setup/flash-manifest";
import { EngineProcess, type LogRing } from "../process";
import { StreamCache } from "../yue2/streams";
import { FlashClient } from "./client";

export class FlashSupervisor extends EngineProcess<FlashStatus> {
  readonly client: FlashClient;
  readonly streams = new StreamCache();
  private device = "";
  private precision = "";

  private loops = 0;
  private drafter = false;
  private model: FlashLmModel = "stock";

  constructor(
    events: EventBus,
    ring: LogRing,
    private settings: SettingsRepo,
  ) {
    super(events, ring, "flash.log", "ACE Music Flash", "[Flash] ");
    this.hostName = "flash";
    this.client = new FlashClient(() => this.baseUrl());
    this.refreshInstallState();
  }

  status(): FlashStatus {
    return { state: this.state, message: this.message, port: config.flashPort, device: this.device, precision: this.precision, model: this.model, loops: this.loops, drafter: this.drafter, installed: flashInstalled() };
  }

  baseUrl() {
    return this.host?.active() ? this.host.url("flash") : `http://127.0.0.1:${config.flashPort}`;
  }

  lmModel() {
    return this.model;
  }

  captionFor(caption: string, model: FlashLmModel = this.model) {
    return this.settings.server().flash.trigger ? flashTriggered(model, caption) : caption;
  }

  protected binary() {
    return flashBinary();
  }

  protected cwd() {
    return paths.flashEngine;
  }

  protected args() {
    const args = ["--host", "127.0.0.1", "--port", String(config.flashPort), "--models", paths.flashModels, "--loras", config.adaptersDir];
    const flash = this.settings.server().flash;
    this.model = flashInstalledLm(flash.model).length ? flash.model : "stock";
    const have = flashInstalledLm(this.model);
    const bits = FlashLmPrecision.safeParse(process.env.RUNO_FLASH_BITS).data ?? (have.includes(flash.bits) ? flash.bits : (have[0] ?? flash.bits));
    args.push("--bits", bits, "--loop-depth", String(flash.loops));
    if (this.model !== "stock") args.push("--lm", `${flashLmFile(this.model, have.includes(bits) ? bits : (have[0] ?? bits))}.gguf`);
    if (!flash.drafter || process.env.RUNO_FLASH_DRAFTER === "0") args.push("--no-drafter");
    const hosted = this.host?.active();
    if (config.flashDecoderGpu) args.push("--device", hosted ? `CUDA${config.flashGpu || 0}` : "CUDA0", "--decoder-device", hosted ? `CUDA${config.flashDecoderGpu}` : "CUDA1");
    else if (hosted && config.flashGpu) args.push("--gpu", config.flashGpu);
    else if (hosted && this.settings.get().backend === "cpu") args.push("--device", "CPU");
    args.push(...(process.env.RUNO_FLASH_ARGS ?? "").split(/\s+/).filter(Boolean));
    return args;
  }

  protected env() {
    const env = { ...process.env };
    if (config.flashGpu) env.CUDA_VISIBLE_DEVICES = config.flashDecoderGpu ? `${config.flashGpu},${config.flashDecoderGpu}` : config.flashGpu;
    return env;
  }

  protected installed() {
    return flashReady();
  }

  protected missingMessage() {
    return "ACE Music Flash is not installed, its engine goes in bin/flash and the converted models in models/flash";
  }

  protected async probe() {
    if (!(await this.client.health())) return false;
    const props = await this.client.props();
    this.device = props.device;
    this.precision = props.precision;
    this.loops = props.loops;
    this.drafter = props.drafter;
    return true;
  }

  protected autoStart() {
    return false;
  }

  protected emitStatus() {
    this.events.emit({ type: "flash", status: this.status() });
  }

  protected afterExit() {
    this.device = "";
    this.precision = "";
    this.loops = 0;
    this.drafter = false;
    this.model = "stock";
  }
}
