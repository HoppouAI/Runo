import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { LoraFamily, LoraLayout } from "@runo/shared";
import { config } from "../config";

export type ScannedLora = {
  id: string;
  path: string;
  layout: LoraLayout;
  family: LoraFamily;
  algorithm: string;
  rank: number;
  trigger: string;
  bytes: number;
  mtime: number;
};

type Tensor = { name: string; shape: number[] };

const hiddenSizes: Record<number, LoraFamily> = { 2048: "2b", 2560: "xl" };
const maxHeader = 64 * 1024 * 1024;
const cache = new Map<string, ScannedLora>();

function readHeader(file: string): Record<string, unknown> {
  const fd = openSync(file, "r");
  try {
    const sizeBuf = Buffer.alloc(8);
    readSync(fd, sizeBuf, 0, 8, 0);
    const length = Number(sizeBuf.readBigUInt64LE(0));
    if (length <= 0 || length > maxHeader) return {};
    const headerBuf = Buffer.alloc(length);
    readSync(fd, headerBuf, 0, length, 8);
    return JSON.parse(headerBuf.toString("utf8")) as Record<string, unknown>;
  } finally {
    closeSync(fd);
  }
}

function tensorsOf(header: Record<string, unknown>): Tensor[] {
  return Object.entries(header as Record<string, { shape?: number[] }>)
    .filter(([name, entry]) => name !== "__metadata__" && Array.isArray(entry?.shape))
    .map(([name, entry]) => ({ name, shape: entry.shape as number[] }));
}

export function readSafetensorsHeader(file: string): Tensor[] {
  return tensorsOf(readHeader(file));
}

const flashDown = /^\d+\/(linear_attn|self_attn|mlp)\/[a-z_]+\/A$/;

function isDown(name: string) {
  return name.includes(".lora_A.") || name.includes(".lora_down.") || name.includes(".lora.down.");
}

const ditOnly = /transformer\.layers\.|prompt_encoder\.|lyrics_encoder\.|flow_head|t_embed\.|proj_in\.|ace_music_token_proj/;
const ditInName = /(^|[^a-z])dit([^a-z]|$)/i;

function flashPart(tensors: Tensor[], meta: Record<string, string>, id: string): LoraFamily | null {
  if (meta.target === "dit") return "flash-dit";
  if (!tensors.some((t) => flashDown.test(t.name) || t.name.includes("linear_attn."))) return tensors.some((t) => t.name.includes("transformer.layers.")) ? "flash-dit" : null;
  if (meta.target === "lm" || / lm$/.test(meta.base ?? "")) return "flash";
  if (tensors.some((t) => ditOnly.test(t.name))) return "flash-dit";
  if (tensors.some((t) => t.name.includes("language_model.layers."))) return "flash";
  return ditInName.test(id) ? "flash-dit" : "flash";
}

function dims(t: Tensor | undefined) {
  return { inDim: t?.shape[1] ?? 0, rank: t?.shape[0] ?? 0 };
}

function inFeatures(tensors: Tensor[]) {
  const downs = tensors.filter((t) => isDown(t.name) && t.shape.length === 2);
  const attn = downs.find((t) => t.name.includes("q_proj")) ?? downs.find((t) => t.name.includes("self_attn"));
  if (attn) return dims(attn);
  return dims(downs.find((t) => hiddenSizes[t.shape[1] ?? 0]) ?? downs[0]);
}

function lokrFeatures(tensors: Tensor[]) {
  const module = tensors.find((t) => t.name.includes("q_proj") && t.name.endsWith(".lokr_w1"))?.name.replace(/\.lokr_w1$/, "");
  if (!module) return { inDim: 0, rank: 0 };
  const w1 = tensors.find((t) => t.name === `${module}.lokr_w1`);
  const w2 = tensors.find((t) => t.name === `${module}.lokr_w2`) ?? tensors.find((t) => t.name === `${module}.lokr_w2_b`);
  if (!w1 || !w2 || w1.shape.length !== 2 || w2.shape.length !== 2) return { inDim: 0, rank: 0 };
  const w2a = tensors.find((t) => t.name === `${module}.lokr_w2_a`);
  return { inDim: (w1.shape[1] ?? 0) * (w2.shape[1] ?? 0), rank: w2a?.shape[1] ?? 0 };
}

function isV1(tensors: Tensor[]) {
  return tensors.some((t) => t.name.startsWith("lyric_encoder.") || /^transformer_blocks\.\d+\.attn\.to_q\./.test(t.name));
}

export function inspectSafetensors(file: string, id = "") {
  const header = readHeader(file);
  const tensors = tensorsOf(header);
  const meta = (header.__metadata__ ?? {}) as Record<string, string>;
  const lokr = tensors.some((t) => t.name.includes(".lokr_w1") || t.name.includes(".lokr_w2"));
  const part = flashPart(tensors, meta, id);
  if (part) {
    const down = tensors.find((t) => flashDown.test(t.name) || isDown(t.name));
    return { family: part, rank: down?.shape[0] ?? 0, algorithm: lokr ? "lokr" : "lora", trigger: (meta.trigger ?? "").trim() };
  }
  const { inDim, rank } = lokr ? lokrFeatures(tensors) : inFeatures(tensors);
  const family: LoraFamily = isV1(tensors) ? "v1" : (hiddenSizes[inDim] ?? "unknown");
  return { family, rank, algorithm: lokr ? "lokr" : "lora", trigger: "" };
}

function entryFor(id: string, path: string, file: string, layout: LoraLayout): ScannedLora | null {
  if (!existsSync(file)) return null;
  const stat = statSync(file);
  const key = `${id}:${stat.size}:${stat.mtimeMs}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let info = { family: "unknown" as LoraFamily, rank: 0, algorithm: "lora", trigger: "" };
  try {
    info = inspectSafetensors(file, id);
  } catch {
    info = { family: "unknown", rank: 0, algorithm: "lora", trigger: "" };
  }
  const entry: ScannedLora = { id, path, layout, ...info, bytes: stat.size, mtime: stat.mtimeMs };
  cache.set(key, entry);
  return entry;
}

export function scanLoras(): ScannedLora[] {
  const dir = config.adaptersDir;
  if (!existsSync(dir)) return [];
  const out: ScannedLora[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = resolve(dir, name);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.isFile() && name.toLowerCase().endsWith(".safetensors")) {
      const entry = entryFor(name, full, full, "file");
      if (entry) out.push(entry);
    } else if (stat.isDirectory()) {
      const entry = entryFor(name, full, resolve(full, "adapter_model.safetensors"), "folder");
      if (entry) out.push(entry);
    }
  }
  return out;
}
