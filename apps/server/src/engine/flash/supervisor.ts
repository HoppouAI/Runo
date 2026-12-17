import { FlashLmPrecision, flashLmFile, flashTriggered, type FlashLmModel, type FlashStatus } from "@runo/shared";
import { config, paths } from "../../config";
import type { SettingsRepo } from "../../db/repos/settings";
import type { EventBus } from "../../events";
import { flashInstalled, flashInstalledLm, flashReady } from "../../setup/flash-manifest";
import { HostedEngine, type EngineHost, type LogRing } from "../process";
import { StreamCache } from "../yue2/streams";
import { FlashClient } from "./client";

export class FlashSupervisor extends HostedEngine<FlashStatus> {
  readonly client: FlashClient;
  readonly streams = new StreamCache();
  private device = "";
  private precision = "";

  private loops = 0;
  private drafter = false;
  private model: FlashLmModel = "stock";
  private parallel = 1;
  private readonly held = new Map<string, number>();
  onSlots: () => void = () => undefined;

  constructor(
    events: EventBus,
    ring: LogRing,
    host: EngineHost,
    private settings: SettingsRepo,
  ) {
    super(events, ring, host, "flash", "ACE Music Flash");
    this.client = new FlashClient(() => this.baseUrl());
    this.refreshInstallState();
  }

  status(): FlashStatus {
    return { state: this.state, message: this.message, port: config.runoPort, device: this.device, precision: this.precision, model: this.model, loops: this.loops, drafter: this.drafter, installed: flashInstalled() };
  }

  lmModel() {
    return this.model;
  }

  holdSlots(jobId: string, clips: number) {
    this.held.set(jobId, clips);
  }

  freeSlot(jobId: string) {
    const n = this.held.get(jobId);
    if (n === undefined) return;
    this.held.set(jobId, Math.max(0, n - 1));
    this.onSlots();
  }

  dropSlots(jobId: string) {
    if (this.held.delete(jobId)) this.onSlots();
  }

  holding(jobId: string) {
    return this.held.has(jobId);
  }

  freeSlots() {
    let used = 0;
    for (const n of this.held.values()) used += n;
    return Math.max(0, this.parallel - used);
  }

  captionFor(caption: string, model: FlashLmModel = this.model) {
    return this.settings.server().flash.trigger ? flashTriggered(model, caption) : caption;
  }

  protected args() {
    const args = ["--models", paths.flashModels, "--loras", config.adaptersDir];
    const flash = this.settings.server().flash;
    this.model = flashInstalledLm(flash.model).length ? flash.model : "stock";
    const have = flashInstalledLm(this.model);
    const bits = FlashLmPrecision.safeParse(process.env.RUNO_FLASH_BITS).data ?? (have.includes(flash.bits) ? flash.bits : (have[0] ?? flash.bits));
    args.push("--bits", bits, "--loop-depth", String(flash.loops));
    if (this.model !== "stock") args.push("--lm", `${flashLmFile(this.model, have.includes(bits) ? bits : (have[0] ?? bits))}.gguf`);
    if (!flash.drafter || process.env.RUNO_FLASH_DRAFTER === "0") args.push("--no-drafter");
    const s = this.settings.get();
    args.push("--memory", s.modelMemory === "all" ? "keep" : s.modelMemory === "unload" ? "low" : "fit");
    if (s.idleUnload && s.modelMemory !== "unload") args.push("--idle-unload", String(s.idleUnload * 60));
    if (s.preload.includes("flash")) args.push("--prewarm");
    if (config.flashDecoderGpu) args.push("--device", `CUDA${config.flashGpu || 0}`, "--decoder-device", `CUDA${config.flashDecoderGpu}`);
    else if (config.flashGpu && this.settings.get().backend !== "cpu") args.push("--gpu", config.flashGpu);
    args.push(...(process.env.RUNO_FLASH_ARGS ?? "").split(/\s+/).filter(Boolean));
    return args;
  }

  protected installed() {
    return flashReady();
  }

  protected missingMessage() {
    return "ACE Music Flash is not installed yet, add it from Setup";
  }

  protected async probe() {
    if (!(await this.client.health())) return false;
    const props = await this.client.props();
    this.device = props.device;
    this.precision = props.precision;
    this.loops = props.loops;
    this.drafter = props.drafter;
    this.parallel = props.parallel;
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
    this.parallel = 1;
  }
}
