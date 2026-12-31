import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { ditFile, isFission, lmFileFor, maxClips, sepFiles, tierInfo, vaeFile, type EngineFeatures, type EngineStatus, type GpuBackend, type SepModel } from "@runo/shared";
import { config } from "../config";
import { mainDevice, songDevice } from "./devices";
import type { EventBus } from "../events";
import type { SettingsRepo } from "../db/repos/settings";
import { aceListenReady, coreModelsInstalled, installedLmSizes, installedTiers, resolveInstalledModel } from "../setup/manifest";
import { findCustomLm } from "../setup/custom-models";
import { runoBinary, runoInstalled } from "../setup/runo-manifest";
import { AceClient } from "./client";
import { missingSepModels } from "./separate";
import { HostedEngine, type EngineHost, type LogRing } from "./process";
import type { ProgressTracker } from "./progress";
import type { Servers } from "./servers";
import { StreamCache } from "./yue2/streams";

const backendDevice: Record<GpuBackend, string | undefined> = {
  auto: undefined,
  cuda: "CUDA0",
  vulkan: "Vulkan0",
  cpu: "CPU",
};

const allSep: SepModel[] = ["vocals", "karaoke", "multi", "dereverb"];
const allFission: SepModel[] = ["fissionSmall", "fissionLarge", "fissionDereverb"];
const newRemovers: SepModel[] = ["deecho", "deeffect"];

const emptyModels = () => ({ lm: [], embedding: [], dit: [], vae: [] });

const noFeatures: EngineFeatures = { flowEdit: false, vramBudget: false, remake: false, remakeOrder: false, remakeListen: false, lmRemix: false, idleUnload: false, lmBatch: false, prewarm: false, stemFission: false, voice: false, voicePitch: false, rvc: false, deecho: false };

export class EngineSupervisor extends HostedEngine<EngineStatus> {
  readonly client: AceClient;
  readonly streams = new StreamCache();
  private models: EngineStatus["models"] = emptyModels();
  private adapters: string[] = [];
  private sep: string[] = [];
  private featureCache: { key: string; features: EngineFeatures } | null = null;
  private oomHinted = 0;

  constructor(
    events: EventBus,
    ring: LogRing,
    host: EngineHost,
    private settings: SettingsRepo,
    private progress: ProgressTracker,
  ) {
    super(events, ring, host, "ace", "ACE-Step");
    this.client = new AceClient(() => this.baseUrl(), () => this.vaeModel(), undefined, undefined, () => songDevice(this.settings.server()));
    this.refreshInstallState();
    setInterval(() => void this.syncModels(), 30000).unref();
  }

  servers!: Servers;

  vaeModel() {
    const picked = this.settings.get().vaeModel;
    if (!picked) return `${vaeFile}.gguf`;
    return existsSync(resolve(config.modelsDir, picked)) ? picked : `${vaeFile}.gguf`;
  }

  resolveModel(file: string) {
    return resolveInstalledModel(file);
  }

  customLm() {
    return findCustomLm(this.settings.server().customLm)?.file ?? null;
  }

  lmModel() {
    const s = this.settings.get();
    return this.customLm() ?? this.resolveModel(`${lmFileFor(s.lmSize, s.lmQuality)}.gguf`);
  }

  missingSep(models: SepModel[]) {
    const unread = (m: SepModel) => {
      const reads = isFission(m) ? this.features().stemFission : newRemovers.includes(m) ? this.features().deecho : null;
      return reads !== null && (!reads || (this.sep.length > 0 && !sepFiles(m).some((f) => this.sep.includes(f))));
    };
    return [...new Set([...missingSepModels(models), ...models.filter(unread)])];
  }

  hasSep(model: SepModel) {
    return this.missingSep([model]).length === 0 || !!this.servers?.usable("stems", { sep: [model] });
  }

  canEncode() {
    return this.state !== "missing" && existsSync(resolve(config.modelsDir, this.vaeModel()));
  }

  status(): EngineStatus {
    return {
      state: this.state,
      message: this.message,
      port: config.runoPort,
      backend: this.settings.get().backend,
      models: this.models,
      adapters: this.adapters,
      installedTiers: installedTiers(),
      installedLm: installedLmSizes(),
      stemsReady: this.missingSep(allSep).length === 0 || !!this.servers?.usable("stems", { sep: allSep }),
      fissionReady: { small: this.hasSep("fissionSmall"), large: this.hasSep("fissionLarge"), dereverb: this.hasSep("fissionDereverb") },
      uvrReverbReady: this.hasSep("dereverb"),
      dereverbReady: this.hasSep("dereverb") || this.hasSep("fissionDereverb"),
      echoReady: this.hasSep("deecho"),
      effectsReady: this.hasSep("deeffect"),
      features: this.features(),
    };
  }

  async syncModels() {
    if (this.state !== "ready" && this.state !== "busy") return;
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

  features(): EngineFeatures {
    const bin = runoBinary();
    try {
      const st = statSync(bin);
      const key = `${bin}:${st.size}:${st.mtimeMs}`;
      if (this.featureCache?.key === key) return this.featureCache.features;
      const text = readFileSync(bin).toString("latin1");
      const features = { flowEdit: text.includes("flow_edit_strength"), vramBudget: text.includes("--vram-budget"), remake: text.includes("[Remake]"), remakeOrder: text.includes("remake_before"), remakeListen: text.includes("hears the source for"), lmRemix: text.includes("lm_source_codes"), idleUnload: text.includes("--idle-unload"), lmBatch: text.includes("[LM-KV] Resized"), prewarm: text.includes("--prewarm-dit"), stemFission: text.includes("stem-fission"), voice: text.includes("/voice/convert"), voicePitch: text.includes("hsvc-rmvpe"), rvc: text.includes("rvc-contentvec"), deecho: text.includes("vr_cascaded") };
      this.featureCache = { key, features };
      return features;
    } catch {
      return noFeatures;
    }
  }

  protected args() {
    const s = this.settings.get();
    const args = ["--models", config.modelsDir, "--adapters", config.adaptersDir, "--max-batch", this.features().lmBatch ? String(maxClips) : "1"];
    if (s.modelMemory === "all") args.push("--keep-loaded");
    else if (s.modelMemory === "fit" && this.features().vramBudget) args.push("--vram-budget", "auto");
    if (s.idleUnload && s.modelMemory !== "unload" && this.features().idleUnload) args.push("--idle-unload", String(s.idleUnload * 60));
    const warmTier = tierInfo[s.modelTier].engine === "ace" ? s.modelTier : installedTiers().find((t) => tierInfo[t].engine === "ace");
    if (s.preload.includes("ace") && warmTier && this.features().prewarm) {
      if (s.modelMemory !== "unload") args.push("--prewarm-lm", this.lmModel());
      args.push("--prewarm-dit", this.resolveModel(`${ditFile(warmTier, s.modelQuality)}.gguf`));
    }
    const tile = s.decodeTile || (s.backend === "vulkan" ? 512 : 0);
    if (tile) args.push("--vae-chunk", String(tile));
    const forced = mainDevice(s) || backendDevice[s.backend];
    if (forced) args.push("--device", forced);
    return args;
  }

  protected installed() {
    const { stemFission, deecho } = this.features();
    const splitters = [...allSep, ...(stemFission ? allFission : []), ...(deecho ? newRemovers : [])];
    return this.canGenerate() || (runoInstalled() && splitters.some((m) => missingSepModels([m]).length === 0));
  }

  canGenerate() {
    return runoInstalled() && ((coreModelsInstalled() && installedTiers().some((tier) => tier !== "yue2" && tier !== "flash")) || aceListenReady());
  }

  protected missingMessage() {
    return runoInstalled() ? "ACE-Step is not installed yet, add it from Setup" : "The Runo engine is not installed yet, run Setup";
  }

  protected async probe() {
    if (!(await this.client.health())) return false;
    const props = await this.client.props();
    const { sep, ...models } = props.models;
    this.models = models;
    this.sep = sep;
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
    const oom = /failed to allocate \w+ buffer of size (\d+)|ErrorOutOfDeviceMemory|CUDA error: out of memory|cudaMalloc failed/.exec(line);
    if (!oom || Date.now() - this.oomHinted < 10000) return;
    this.oomHinted = Date.now();
    const gb = oom[1] ? ` (it asked for ${(Number(oom[1]) / 1024 ** 3).toFixed(1)} GB)` : "";
    const decoding = this.progress.anyIn("decode");
    const fix = decoding ? "Pick a smaller Decode tile under Settings, ACE-Step" : "Set Model memory to Low memory under Settings, Engine, or pick a smaller model quality";
    this.log(`The GPU ran out of memory${gb}. ${fix}, then try again`);
  }
}
