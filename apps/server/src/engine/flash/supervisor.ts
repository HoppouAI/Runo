import type { FlashStatus } from "@runo/shared";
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

  constructor(
    events: EventBus,
    ring: LogRing,
    private settings: SettingsRepo,
  ) {
    super(events, ring, "flash.log", "ACE Music Flash", "[Flash] ");
    this.client = new FlashClient(`http://127.0.0.1:${config.flashPort}`);
    this.refreshInstallState();
  }

  status(): FlashStatus {
    return { state: this.state, message: this.message, port: config.flashPort, device: this.device, precision: this.precision, loops: this.loops, drafter: this.drafter, installed: flashInstalled() };
  }

  protected binary() {
    return flashBinary();
  }

  protected cwd() {
    return paths.flashEngine;
  }

  protected args() {
    const args = ["--host", "127.0.0.1", "--port", String(config.flashPort), "--models", paths.flashModels];
    const flash = this.settings.server().flash;
    const have = flashInstalledLm();
    const bits = process.env.RUNO_FLASH_BITS || (have.includes(flash.bits) ? flash.bits : (have[0] ?? flash.bits));
    args.push("--bits", bits, "--loop-depth", String(flash.loops));
    if (!flash.drafter || process.env.RUNO_FLASH_DRAFTER === "0") args.push("--no-drafter");
    if (config.flashDecoderGpu) args.push("--device", "CUDA0", "--decoder-device", "CUDA1");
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
  }
}
