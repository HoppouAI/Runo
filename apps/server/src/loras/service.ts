import { rmSync } from "node:fs";
import { loraDisplayName, type Lora, type LoraFamily, type LoraMergeRequest, type LoraPatch } from "@runo/shared";
import { config } from "../config";
import type { LorasRepo } from "../db/repos/loras";
import type { EngineSupervisor } from "../engine/supervisor";
import type { Downloader } from "../setup/downloads";
import { importUpload } from "./import";
import { planLoraDownloads } from "./fetch";
import { findUv, pythonReady } from "../setup/python-env";
import { mergeLoras } from "./merge";
import { scanLoras, type ScannedLora } from "./scan";

const onDemand = (family: string | undefined) => family === "flash" || family === "flash-dit";
const familyOf = (found: LoraFamily, picked = "") => (onDemand(found) && onDemand(picked) ? (picked as LoraFamily) : found);

export class LoraService {
  constructor(
    private repo: LorasRepo,
    private engine: EngineSupervisor,
    private downloader: Downloader,
  ) {}

  folder() {
    return config.adaptersDir;
  }

  list(): Lora[] {
    const metas = this.repo.all();
    const loaded = new Set(this.engine.status().adapters);
    return scanLoras().map((s) => {
      const meta = metas.get(s.id) ?? this.repo.ensure(s.id, loraDisplayName(s.id));
      return {
        id: s.id,
        name: meta.name,
        notes: meta.notes,
        family: familyOf(s.family, meta.family),
        algorithm: s.algorithm,
        layout: s.layout,
        rank: s.rank,
        trigger: s.trigger,
        bytes: s.bytes,
        favorite: meta.favorite,
        loaded: onDemand(s.family) || loaded.has(s.id),
        createdAt: meta.createdAt,
      };
    });
  }

  find(id: string): ScannedLora | null {
    const found = scanLoras().find((s) => s.id === id);
    return found ? { ...found, family: familyOf(found.family, this.repo.get(id)?.family) } : null;
  }

  rescan(): Lora[] {
    const list = this.list();
    const ids = new Set(list.map((l) => l.id));
    for (const id of this.repo.all().keys()) if (!ids.has(id)) this.repo.remove(id);
    const engineHas = this.engine.status().adapters;
    const same = engineHas.length === ids.size && engineHas.every((id) => ids.has(id));
    if (!same) this.engine.modelsChanged();
    return list;
  }

  ensureLoaded(id: string) {
    if (onDemand(this.find(id)?.family)) return;
    if (!this.engine.status().adapters.includes(id)) this.engine.modelsChanged();
  }

  update(id: string, patch: LoraPatch) {
    this.repo.ensure(id, loraDisplayName(id));
    this.repo.update(id, patch);
    return this.list().find((l) => l.id === id) ?? null;
  }

  remove(id: string) {
    const found = this.find(id);
    if (found) rmSync(found.path, { recursive: true, force: true });
    this.repo.remove(id);
    this.engine.modelsChanged();
  }

  importUpload(tmp: string, originalName: string) {
    const ids = importUpload(tmp, originalName);
    for (const id of ids) this.repo.ensure(id, loraDisplayName(id));
    this.engine.modelsChanged();
    return ids;
  }

  async fetch(source: string) {
    const items = await planLoraDownloads(source);
    this.downloader.clearFinished();
    this.downloader.enqueue(items);
    return items;
  }

  canMerge() {
    return pythonReady() || !!findUv();
  }

  async merge(req: LoraMergeRequest) {
    const result = await mergeLoras(req, (id) => this.find(id));
    this.repo.ensure(result.id, loraDisplayName(result.id));
    const recipe = req.inputs.map((i) => `${loraDisplayName(i.id)} at ${i.weight}%`).join(" + ");
    this.repo.update(result.id, { notes: `${req.mode === "svd" ? "Compressed" : "Stacked"} merge of ${recipe}` });
    this.engine.modelsChanged();
    return result;
  }
}
