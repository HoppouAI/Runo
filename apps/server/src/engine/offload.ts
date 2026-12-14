import { OffloadEngines, offloadFlashHeader, type FlashLmModel, type OffloadStatus, type OffloadTask, type SepModel } from "@runo/shared";
import type { SettingsRepo } from "../db/repos/settings";
import { AceClient, EngineError } from "./client";
import { FlashClient } from "./flash/client";
import { cleanEngineUrl, missingRemoteSep } from "./remote";
import type { EngineSupervisor } from "./supervisor";

type Need = { dit?: string; sep?: SepModel[]; vae?: string; lm?: string; adapter?: string; flash?: boolean };

const emptyModels = () => ({ dit: [] as string[], lm: [] as string[], vae: [] as string[], embedding: [] as string[], sep: [] as string[] });

export class Offload {
  readonly client: AceClient;
  readonly flash: FlashClient;
  private state: OffloadStatus["state"] = "off";
  private message = "";
  private models = emptyModels();
  private adapters: string[] = [];
  private engines = OffloadEngines.parse({});
  private checking: Promise<void> | null = null;
  private seenUrl = "";

  constructor(
    private settings: SettingsRepo,
    private engine: EngineSupervisor,
    private onChange: () => void,
  ) {
    this.client = new AceClient(
      () => this.url(),
      () => this.engine.vaeModel(),
      () => this.key(),
    );
    this.flash = new FlashClient(
      () => `${this.url()}/flash`,
      () => {
        const { bits, model, loops, drafter } = this.settings.server().flash;
        return { authorization: `Bearer ${this.key()}`, [offloadFlashHeader]: JSON.stringify({ bits, model, loops, drafter }) };
      },
    );
    setInterval(() => void this.check(), 30000).unref();
    setTimeout(() => void this.check(), 0);
  }

  url() {
    return cleanEngineUrl(this.settings.server().offloadUrl);
  }

  private key() {
    return this.settings.server().offloadKey.trim();
  }

  check(): Promise<void> {
    this.checking ??= this.probe().finally(() => {
      this.checking = null;
    });
    return this.checking;
  }

  private async probe() {
    const before = JSON.stringify(this.status());
    const url = this.url();
    if (!url) {
      this.state = "off";
      this.message = "";
      this.models = emptyModels();
      this.adapters = [];
      this.engines = OffloadEngines.parse({});
    } else {
      if (url !== this.seenUrl) this.state = "connecting";
      try {
        const props = await this.client.props(AbortSignal.timeout(6000));
        this.models = { ...emptyModels(), ...props.models };
        this.adapters = props.adapters;
        this.engines = await this.readEngines(url);
        this.state = "online";
        this.message = "";
      } catch (err) {
        this.state = "offline";
        this.message = err instanceof EngineError && err.status === 401 ? "The offload server turned down the key, check it matches" : "Could not reach the offload server, check the address and that it is running";
      }
    }
    this.seenUrl = url;
    if (before !== JSON.stringify(this.status())) this.onChange();
  }

  private async readEngines(url: string) {
    try {
      const res = await fetch(`${url}/engines`, { headers: { authorization: `Bearer ${this.key()}` }, signal: AbortSignal.timeout(6000) });
      return OffloadEngines.parse(res.ok ? await res.json() : {});
    } catch {
      return OffloadEngines.parse({});
    }
  }

  usable(task: OffloadTask, need: Need = {}) {
    if (this.state !== "online" || !this.settings.server().offloadTasks[task]) return false;
    const m = this.models;
    if (task === "generate") {
      if (need.flash) return this.engines.flash;
      const ace = m.embedding.length > 0 && m.vae.includes(need.vae || this.engine.vaeModel());
      if (!need.dit) return this.engines.flash || (ace && m.dit.length > 0 && m.lm.length > 0);
      return ace && m.dit.includes(need.dit) && (!need.lm || m.lm.includes(need.lm)) && (!need.adapter || this.adapters.includes(need.adapter));
    }
    if (task === "encode" || task === "decode") return m.vae.includes(need.vae || this.engine.vaeModel());
    if (task === "analyze") return m.lm.length > 0 && m.dit.length > 0 && m.embedding.length > 0;
    if (task === "lyrics") return m.embedding.length > 0 && (need.dit ? m.dit.includes(need.dit) : m.dit.length > 0);
    return need.sep ? missingRemoteSep(m.sep, need.sep).length === 0 : m.sep.length > 0;
  }

  flashModel(): FlashLmModel {
    const want = this.settings.server().flash.model;
    return this.engines.flashLm.includes(want) ? want : "stock";
  }

  async use<T>(task: OffloadTask, need: Need, remote: (client: AceClient) => Promise<T>, local: () => Promise<T>): Promise<T> {
    if (this.usable(task, need)) {
      try {
        return await remote(this.client);
      } catch (err) {
        if (err instanceof Error && (err.name === "AbortError" || err.message === "Cancelled")) throw err;
        console.warn(`offload ${task} failed, running it here instead: ${err instanceof Error ? err.message : String(err)}`);
        if (err instanceof EngineError && err.status === 0) void this.check();
      }
    }
    return local();
  }

  status(): OffloadStatus {
    const ready = { generate: this.usable("generate"), decode: this.usable("decode"), encode: this.usable("encode"), analyze: this.usable("analyze"), lyrics: this.usable("lyrics"), stems: this.usable("stems") };
    return { state: this.state, message: this.message, ready, vae: this.models.vae, dit: this.models.dit.length, lm: this.models.lm.length, sep: this.models.sep.length, flash: this.engines.flash };
  }
}
