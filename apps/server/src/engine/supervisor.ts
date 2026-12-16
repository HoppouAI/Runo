import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { lmFileFor, maxClips, vaeFile, type EngineFeatures, type EngineStatus, type GpuBackend, type SepModel } from "@runo/shared";
import { config, paths } from "../config";
import type { EventBus } from "../events";
import type { SettingsRepo } from "../db/repos/settings";
import { coreModelsInstalled, engineBinary, engineInstalled, installedLmSizes, installedTiers, pickModelFile, resolveInstalledModel } from "../setup/manifest";
import { findCustomLm } from "../setup/custom-models";
import { yue2Ready } from "../setup/yue2-manifest";
import { flashReady } from "../setup/flash-manifest";
import { runoBinary } from "../setup/runo-manifest";
import { AceClient } from "./client";
import { missingSepModels } from "./separate";
import { EngineProcess, type LogRing } from "./process";
import type { ProgressTracker } from "./progress";
import type { Servers } from "./servers";
import { cleanEngineUrl, missingRemoteSep, remoteFeatures, remoteLmSizes, remoteTiers } from "./remote";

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

const noFeatures: EngineFeatures = { flowEdit: false, vramBudget: false, remake: false, remakeOrder: false, remakeListen: false, lmRemix: false, idleUnload: false, lmBatch: false };

export class EngineSupervisor extends EngineProcess<EngineStatus> {
  readonly client: AceClient;
  private models: EngineStatus["models"] = emptyModels();
  private adapters: string[] = [];
  private sep: string[] = [];
  private remoteDefaults: Record<string, unknown> = {};
  private linked = false;
  private linking: Promise<EngineStatus> | null = null;
  private featureCache: { key: string; features: EngineFeatures } | null = null;

  constructor(
    events: EventBus,
    ring: LogRing,
    private settings: SettingsRepo,
    private progress: ProgressTracker,
  ) {
    super(events, ring, "engine.log", "the engine");
    this.hostName = "ace";
    this.client = new AceClient(() => this.baseUrl(), () => this.vaeModel());
    this.refreshInstallState();
    setInterval(() => void (this.isRemote() ? this.checkRemote() : this.syncModels()), 30000).unref();
  }

  isRemote() {
    return this.settings.server().engineMode === "remote";
  }

  servers!: Servers;

  baseUrl() {
    if (this.isRemote()) return cleanEngineUrl(this.settings.server().engineUrl);
    return this.host?.active() ? this.host.url("ace") : `http://127.0.0.1:${config.enginePort}`;
  }

  vaeModel() {
    const picked = this.settings.get().vaeModel;
    if (!picked) return `${vaeFile}.gguf`;
    const have = this.isRemote() ? this.models.vae.includes(picked) : existsSync(resolve(config.modelsDir, picked));
    return have ? picked : `${vaeFile}.gguf`;
  }

  resolveModel(file: string) {
    if (!this.isRemote()) return resolveInstalledModel(file);
    const picked = pickModelFile([...this.models.dit, ...this.models.lm], file);
    if (this.models.lm.includes(picked) || !file.startsWith("acestep-5Hz-lm-")) return picked;
    return this.models.lm[0] ?? picked;
  }

  customLm() {
    return findCustomLm(this.settings.server().customLm, this.isRemote() ? this.models.lm : null)?.file ?? null;
  }

  lmModel() {
    const s = this.settings.get();
    return this.customLm() ?? this.resolveModel(`${lmFileFor(s.lmSize, s.lmQuality)}.gguf`);
  }

  hasModel(file: string) {
    return !this.isRemote() || this.models.dit.includes(file) || this.models.lm.includes(file);
  }

  remoteModels() {
    return this.isRemote() ? this.models.dit : null;
  }

  hasAdapter(id: string) {
    return !this.isRemote() || this.adapters.includes(id);
  }

  missingSep(models: SepModel[]) {
    return this.isRemote() ? missingRemoteSep(this.sep, models) : missingSepModels(models);
  }

  status(): EngineStatus {
    const remote = this.isRemote();
    return {
      state: this.state,
      message: this.message,
      port: config.enginePort,
      backend: this.settings.get().backend,
      models: this.models,
      adapters: this.adapters,
      installedTiers: remote ? [...remoteTiers(this.models.dit), ...(yue2Ready() ? (["yue2"] as const) : []), ...(flashReady() ? (["flash"] as const) : [])] : installedTiers(),
      installedLm: remote ? remoteLmSizes(this.models.lm) : installedLmSizes(),
      stemsReady: this.missingSep(["vocals", "karaoke", "multi", "dereverb"]).length === 0,
      megaReady: this.missingSep(["mega"]).length === 0,
      remote,
      features: this.features(),
    };
  }

  override start() {
    return this.isRemote() ? this.connect() : super.start();
  }

  override async restart() {
    if (!this.isRemote()) return super.restart();
    await super.stop();
    return this.connect();
  }

  override async stop() {
    await super.stop();
    if (!this.linked) return;
    this.linked = false;
    this.setState("stopped", "");
  }

  override refreshInstallState() {
    if (this.isRemote() && (this.linked || this.linking)) return;
    super.refreshInstallState();
  }

  override modelsChanged() {
    if (this.isRemote()) return void this.checkRemote(true);
    super.modelsChanged();
  }

  async retarget() {
    if (this.linking) await this.linking.catch(() => undefined);
    await this.stop();
    this.models = emptyModels();
    this.adapters = [];
    this.sep = [];
    this.remoteDefaults = {};
    this.refreshInstallState();
    this.emitStatus();
    return this.state === "stopped" && this.autoStart() ? this.start() : this.status();
  }

  private connect() {
    this.linking ??= this.link().finally(() => {
      this.linking = null;
    });
    return this.linking;
  }

  private async link() {
    if (!this.baseUrl()) {
      this.linked = false;
      this.setState("error", "Add the engine server address under Settings, Engine");
      return this.status();
    }
    this.setState("starting", "Connecting to the engine server");
    this.linked = await this.probe().catch(() => false);
    const found = `${this.models.dit.length} sound models and ${this.adapters.length} LoRAs there`;
    this.pushLog(`[Runo] ${new Date().toISOString()} ${this.linked ? `connected to the engine server, ${found}` : "could not reach the engine server"}`);
    if (this.linked) this.setState(this.isBusy() ? "busy" : "ready", "");
    else this.setState("error", "Could not reach the engine server, check the address under Settings, Engine and that the server is still up");
    return this.status();
  }

  async syncModels() {
    if (this.isRemote() || (this.state !== "ready" && this.state !== "busy")) return;
    const before = JSON.stringify([this.models, this.adapters, this.sep]);
    try {
      const props = await this.client.props(AbortSignal.timeout(3000));
      const { sep, ...models } = props.models;
      this.models = models;
      this.sep = sep;
      this.adapters = props.adapters;
    } catch {
      return;
    }
    if (before !== JSON.stringify([this.models, this.adapters, this.sep])) this.emitStatus();
  }

  private async checkRemote(force = false) {
    if (!this.isRemote() || this.linking || this.state === "starting" || this.state === "stopped") return;
    if (this.state === "busy" && !force) return;
    const seen = () => JSON.stringify([this.models, this.adapters, this.sep]);
    const before = seen();
    const ok = await this.probe().catch(() => false);
    if (!this.isRemote() || this.linking) return;
    if (ok && this.state === "error") {
      this.linked = true;
      this.pushLog(`[Runo] ${new Date().toISOString()} the engine server is back`);
      this.setState(this.isBusy() ? "busy" : "ready", "");
    } else if (!ok && this.state === "ready") {
      this.pushLog(`[Runo] ${new Date().toISOString()} lost the engine server`);
      this.setState("error", "Lost the connection to the engine server");
    } else if (ok && before !== seen()) this.emitStatus();
  }

  features(): EngineFeatures {
    if (this.isRemote()) return remoteFeatures(this.remoteDefaults);
    const bin = this.host?.active() ? runoBinary() : engineBinary();
    try {
      const st = statSync(bin);
      const key = `${bin}:${st.size}:${st.mtimeMs}`;
      if (this.featureCache?.key === key) return this.featureCache.features;
      const text = readFileSync(bin).toString("latin1");
      const features = { flowEdit: text.includes("flow_edit_strength"), vramBudget: text.includes("--vram-budget"), remake: text.includes("[Remake]"), remakeOrder: text.includes("remake_before"), remakeListen: text.includes("hears the source for"), lmRemix: text.includes("lm_source_codes"), idleUnload: text.includes("--idle-unload"), lmBatch: text.includes("[LM-KV] Resized") };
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
    const args = ["--host", "127.0.0.1", "--port", String(config.enginePort), "--models", config.modelsDir, "--adapters", config.adaptersDir, "--max-batch", this.features().lmBatch ? String(maxClips) : "1"];
    if (s.modelMemory === "all") args.push("--keep-loaded");
    else if (s.modelMemory === "fit" && this.features().vramBudget) args.push("--vram-budget", "auto");
    if (s.idleUnload && s.modelMemory !== "unload" && this.features().idleUnload) args.push("--idle-unload", String(s.idleUnload * 60));
    const tile = s.decodeTile || (s.backend === "vulkan" ? 512 : 0);
    if (tile) args.push("--vae-chunk", String(tile));
    const forced = backendEnv[s.backend];
    if (this.host?.active() && forced) args.push("--device", forced);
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
    if (this.isRemote()) return true;
    return engineInstalled() && coreModelsInstalled() && installedTiers().some((tier) => tier !== "yue2" && tier !== "flash");
  }

  protected missingMessage() {
    return "Engine or models are not installed yet";
  }

  protected async probe() {
    const signal = this.isRemote() ? AbortSignal.timeout(10000) : undefined;
    if (!(await this.client.health(signal))) return false;
    const props = await this.client.props(signal);
    const { sep, ...models } = props.models;
    this.models = models;
    this.sep = sep;
    this.adapters = props.adapters;
    this.remoteDefaults = props.default;
    return true;
  }

  protected autoStart() {
    return this.isRemote() || this.settings.get().autoStartEngine;
  }

  protected emitStatus() {
    this.events.emit({ type: "engine", status: this.status() });
  }

  protected onLine(line: string) {
    this.progress.parseLine(line);
    if (line.startsWith("[LM-KV] ERROR")) {
      this.crashHint = "";
      return;
    }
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
