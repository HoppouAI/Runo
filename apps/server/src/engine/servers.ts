import { ServerEngines, serverBothHeader, serverFlashHeader, serverName, type FlashLmModel, type ServerLink, type ServerState, type ServerStatus, type ServerTask, type SepModel } from "@runo/shared";
import type { SettingsRepo } from "../db/repos/settings";
import { AceClient, EngineError } from "./client";
import { FlashClient } from "./flash/client";
import { cleanEngineUrl, missingRemoteSep } from "./remote";
import type { ServerAccess } from "./server-access";
import type { EngineSupervisor } from "./supervisor";

export type Need = { dit?: string; sep?: SepModel[]; vae?: string; lm?: string; adapter?: string; flash?: boolean; further?: boolean; rvc?: boolean; pretrained?: string };

const emptyModels = () => ({ dit: [] as string[], lm: [] as string[], vae: [] as string[], embedding: [] as string[], sep: [] as string[] });

export class RemoteServer {
  readonly client: AceClient;
  readonly flash: FlashClient;
  private state: ServerState = "off";
  private message = "";
  private models = emptyModels();
  private adapters: string[] = [];
  private engines = ServerEngines.parse({});
  private checking: Promise<void> | null = null;
  private seenUrl = "";

  constructor(
    readonly id: string,
    private settings: SettingsRepo,
    private engine: EngineSupervisor,
    private onChange: () => void,
  ) {
    this.client = new AceClient(
      () => this.url(),
      () => this.engine.vaeModel(),
      () => this.key(),
      () => ({ [serverBothHeader]: this.both() ? "1" : "0" }),
    );
    this.flash = new FlashClient(
      () => `${this.url()}/flash`,
      () => {
        const { bits, model, drafter } = this.settings.server().flash;
        return { authorization: `Bearer ${this.key()}`, [serverBothHeader]: this.both() ? "1" : "0", [serverFlashHeader]: JSON.stringify({ bits, model, drafter }) };
      },
    );
  }

  config(): ServerLink | undefined {
    return this.settings.server().servers.find((s) => s.id === this.id);
  }

  url() {
    const c = this.config();
    return c?.enabled ? cleanEngineUrl(c.url) : "";
  }

  name() {
    const c = this.config();
    return c ? serverName(c) : "the server";
  }

  access(): ServerAccess {
    return { name: this.name(), url: this.url(), key: this.key() };
  }

  both() {
    return this.config()?.both ?? true;
  }

  private key() {
    return this.config()?.key.trim() ?? "";
  }

  check(): Promise<void> {
    this.checking ??= this.probe().finally(() => {
      this.checking = null;
    });
    return this.checking;
  }

  private async probe() {
    const before = JSON.stringify(this.status(0));
    const url = this.url();
    if (!url) {
      this.state = "off";
      this.message = "";
      this.models = emptyModels();
      this.adapters = [];
      this.engines = ServerEngines.parse({});
    } else {
      if (url !== this.seenUrl) this.state = "connecting";
      try {
        this.engines = await this.readEngines(url);
        const others = this.engines.flash || this.engines.voice || this.engines.train;
        const props = await this.client.props(AbortSignal.timeout(6000)).catch(async (err: unknown) => {
          if (others && err instanceof EngineError && err.status === 503) return null;
          if (this.state !== "online") throw err;
          await new Promise((r) => setTimeout(r, 2500));
          return this.client.props(AbortSignal.timeout(8000));
        });
        this.models = { ...emptyModels(), ...props?.models };
        this.adapters = props?.adapters ?? [];
        this.state = "online";
        this.message = "";
      } catch (err) {
        this.state = "offline";
        this.message = err instanceof EngineError && err.status === 401 ? "The server turned down the key, check it matches" : "Could not reach the server, check the address and that it is running";
      }
    }
    this.seenUrl = url;
    if (before !== JSON.stringify(this.status(0))) this.onChange();
  }

  private async readEngines(url: string) {
    try {
      const res = await fetch(`${url}/engines`, { headers: { authorization: `Bearer ${this.key()}` }, signal: AbortSignal.timeout(6000) });
      return ServerEngines.parse(res.ok ? await res.json() : {});
    } catch {
      return ServerEngines.parse({});
    }
  }

  usable(task: ServerTask, need: Need = {}) {
    const c = this.config();
    if (this.state !== "online" || !c?.enabled || !c.tasks[task]) return false;
    const m = this.models;
    if (task === "voice") return this.engines.voice && (!need.rvc || this.engines.rvc);
    if (task === "train") return this.engines.train && (!need.further || this.engines.further) && (!need.pretrained || this.engines.trainRvc.includes(need.pretrained));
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

  pretrained() {
    return this.usable("train") ? this.engines.trainRvc : [];
  }

  yue2Render() {
    return this.engines.yue2Render;
  }

  flashModel(): FlashLmModel {
    const want = this.settings.server().flash.model;
    return this.engines.flashLm.includes(want) ? want : "stock";
  }

  status(making: number): ServerStatus {
    const ready = { generate: this.usable("generate"), decode: this.usable("decode"), encode: this.usable("encode"), analyze: this.usable("analyze"), lyrics: this.usable("lyrics"), stems: this.usable("stems"), voice: this.usable("voice"), train: this.usable("train") };
    return { id: this.id, name: this.name(), state: this.state, message: this.message, ready, vae: this.models.vae, dit: this.models.dit.length, lm: this.models.lm.length, sep: this.models.sep.length, flash: this.engines.flash, making };
  }
}

export class Servers {
  private links = new Map<string, RemoteServer>();
  making: (id: string) => number = () => 0;

  constructor(
    private settings: SettingsRepo,
    private engine: EngineSupervisor,
    private onChange: () => void,
  ) {
    setInterval(() => void this.check(), 30000).unref();
    setTimeout(() => void this.check(), 0);
  }

  all(): RemoteServer[] {
    const configs = this.settings.server().servers;
    for (const id of this.links.keys()) if (!configs.some((c) => c.id === id)) this.links.delete(id);
    return configs.map((c) => {
      let link = this.links.get(c.id);
      if (!link) {
        link = new RemoteServer(c.id, this.settings, this.engine, this.onChange);
        this.links.set(c.id, link);
        void link.check();
      }
      return link;
    });
  }

  find(id: string) {
    return this.all().find((l) => l.id === id) ?? null;
  }

  able(need: Need) {
    return this.all().filter((l) => l.usable("generate", need));
  }

  pick(task: ServerTask, need: Need = {}) {
    const fit = this.all().filter((l) => l.usable(task, need));
    return fit.sort((a, b) => this.making(a.id) - this.making(b.id))[0] ?? null;
  }

  usable(task: ServerTask, need: Need = {}) {
    return this.all().some((l) => l.usable(task, need));
  }

  on(task: ServerTask, need: Need = {}) {
    const link = this.pick(task, need);
    return link ? ` on ${link.name()}` : "";
  }

  async check() {
    await Promise.all(this.all().map((l) => l.check()));
  }

  async use<T>(task: ServerTask, need: Need, remote: (client: AceClient, server: RemoteServer) => Promise<T>, local: () => Promise<T>): Promise<T> {
    const link = this.pick(task, need);
    if (link) {
      try {
        return await remote(link.client, link);
      } catch (err) {
        if (err instanceof Error && (err.name === "AbortError" || err.message === "Cancelled")) throw err;
        console.warn(`${task} on ${link.name()} failed, running it here instead: ${err instanceof Error ? err.message : String(err)}`);
        if (err instanceof EngineError && err.status === 0) void link.check();
      }
    }
    return local();
  }

  status(): ServerStatus[] {
    return this.all().map((l) => l.status(this.making(l.id)));
  }
}
