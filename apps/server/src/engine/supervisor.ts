import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { vaeFile, type EngineFeatures, type EngineStatus, type GpuBackend } from "@opensuno/shared";
import { config, paths } from "../config";
import type { EventBus } from "../events";
import type { SettingsRepo } from "../db/repos/settings";
import { coreModelsInstalled, engineBinary, engineInstalled, installedLmSizes, installedTiers } from "../setup/manifest";
import { AceClient } from "./client";
import { missingSepModels } from "./separate";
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

const noFeatures: EngineFeatures = { flowEdit: false, vramBudget: false, remake: false, remakeOrder: false, remakeListen: false };

export class EngineSupervisor extends EngineProcess<EngineStatus> {
  readonly client: AceClient;
  private models: EngineStatus["models"] = emptyModels();
  private adapters: string[] = [];
  private featureCache: { key: string; features: EngineFeatures } | null = null;

  constructor(
    events: EventBus,
    ring: LogRing,
    private settings: SettingsRepo,
    private progress: ProgressTracker,
  ) {
    super(events, ring, "engine.log", "the engine");
    this.client = new AceClient(`http://127.0.0.1:${config.enginePort}`, () => this.vaeModel());
    this.refreshInstallState();
  }

  vaeModel() {
    const picked = this.settings.get().vaeModel;
    return picked && existsSync(resolve(config.modelsDir, picked)) ? picked : `${vaeFile}.gguf`;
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
      stemsReady: missingSepModels(["vocals", "karaoke", "multi", "dereverb"]).length === 0,
      features: this.features(),
    };
  }

  features(): EngineFeatures {
    const bin = engineBinary();
    try {
      const st = statSync(bin);
      const key = `${bin}:${st.size}:${st.mtimeMs}`;
      if (this.featureCache?.key === key) return this.featureCache.features;
      const text = readFileSync(bin).toString("latin1");
      const features = { flowEdit: text.includes("flow_edit_strength"), vramBudget: text.includes("--vram-budget"), remake: text.includes("[Remake]"), remakeOrder: text.includes("remake_before"), remakeListen: text.includes("hears the source for") };
      this.featureCache = { key, features };
      return features;
    } catch {
      return noFeatures;
    }
  }

  protected binary() {
    return engineBinary();
  }

  protected cwd() {
    return paths.engine;
  }

  protected args() {
    const s = this.settings.get();
    const args = ["--host", "127.0.0.1", "--port", String(config.enginePort), "--models", config.modelsDir, "--adapters", config.adaptersDir, "--max-batch", "1"];
    if (s.modelMemory === "all") args.push("--keep-loaded");
    else if (s.modelMemory === "fit" && this.features().vramBudget) args.push("--vram-budget", "auto");
    const tile = s.decodeTile || (s.backend === "vulkan" ? 512 : 0);
    if (tile) args.push("--vae-chunk", String(tile));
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
    if (missing) {
      const wanted = backendNames[missing[1] ?? ""] ?? missing[1];
      const advice = backendAdvice[missing[1] ?? ""] ?? "Pick another backend under Settings, Engine";
      this.crashHint = `The ${wanted} backend could not be loaded, the engine only found ${missing[2]}. ${advice}, or switch the backend to Auto or CPU under Settings, Engine`;
      return;
    }
    const oom = /failed to allocate \w+ buffer of size (\d+)|ErrorOutOfDeviceMemory|CUDA error: out of memory|cudaMalloc failed/.exec(line);
    if (!oom || this.crashHint) return;
    const gb = oom[1] ? ` (it asked for ${(Number(oom[1]) / 1024 ** 3).toFixed(1)} GB)` : "";
    const decoding = this.progress.anyIn("decode");
    const fix = decoding ? "Pick a smaller Decode tile under Settings, Engine" : "Set Model memory to Unload after each step under Settings, Engine, pick a smaller model quality or a 2B model";
    this.crashHint = `The GPU ran out of memory${gb}. ${fix}, then try again`;
  }
}
