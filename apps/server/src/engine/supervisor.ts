import type { EngineStatus, GpuBackend } from "@opensuno/shared";
import { config, paths } from "../config";
import type { EventBus } from "../events";
import type { SettingsRepo } from "../db/repos/settings";
import { coreModelsInstalled, engineBinary, engineInstalled, installedLmSizes, installedTiers } from "../setup/manifest";
import { AceClient } from "./client";
import { EngineProcess, type LogRing } from "./process";
import type { ProgressTracker } from "./progress";

const backendEnv: Record<GpuBackend, string | undefined> = {
  auto: undefined,
  cuda: "CUDA0",
  vulkan: "Vulkan0",
  cpu: "CPU",
};

const backendNames: Record<string, string> = { CUDA0: "CUDA", Vulkan0: "Vulkan", CPU: "CPU" };

const backendAdvice: Record<string, string> = {
  CUDA0: "Install or update the NVIDIA driver (this engine build needs a recent one) and make sure ggml-cuda.dll sits in the engine folder",
  Vulkan0: "Install or update the GPU driver so Vulkan is available and make sure ggml-vulkan.dll sits in the engine folder",
};

const emptyModels = () => ({ lm: [], embedding: [], dit: [], vae: [] });

export class EngineSupervisor extends EngineProcess<EngineStatus> {
  readonly client: AceClient;
  private models: EngineStatus["models"] = emptyModels();
  private adapters: string[] = [];

  constructor(
    events: EventBus,
    ring: LogRing,
    private settings: SettingsRepo,
    private progress: ProgressTracker,
  ) {
    super(events, ring, "engine.log", "the engine");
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

  protected binary() {
    return engineBinary();
  }

  protected cwd() {
    return paths.engine;
  }

  protected args() {
    const args = ["--host", "127.0.0.1", "--port", String(config.enginePort), "--models", config.modelsDir, "--adapters", config.adaptersDir, "--max-batch", "1"];
    if (this.settings.get().keepLoaded) args.push("--keep-loaded");
    return args;
  }

  protected env() {
    const env = { ...process.env };
    const forced = backendEnv[this.settings.get().backend];
    if (forced) env.GGML_BACKEND = forced;
    else delete env.GGML_BACKEND;
    return env;
  }

  protected installed() {
    return engineInstalled() && coreModelsInstalled() && installedTiers().some((tier) => tier !== "yue2");
  }

  protected missingMessage() {
    return "Engine or models are not installed yet";
  }

  protected async probe() {
    if (!(await this.client.health())) return false;
    const props = await this.client.props();
    this.models = props.models;
    this.adapters = props.adapters;
    return true;
  }

  protected autoStart() {
    return this.settings.get().autoStartEngine;
  }

  protected emitStatus() {
    this.events.emit({ type: "engine", status: this.status() });
  }

  protected onLine(line: string) {
    this.progress.parseLine(line);
    const missing = /GGML_BACKEND=(\w+) not found\. Available: (.+)$/.exec(line);
    if (!missing) return;
    const wanted = backendNames[missing[1] ?? ""] ?? missing[1];
    const advice = backendAdvice[missing[1] ?? ""] ?? "Pick another backend under Settings, Engine";
    this.crashHint = `The ${wanted} backend could not be loaded, the engine only found ${missing[2]}. ${advice}, or switch the backend to Auto or CPU under Settings, Engine`;
  }
}
