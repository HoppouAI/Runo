import { closeSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { rvcPretrained, rvcRates, type VoicePretrained } from "@runo/shared";
import { paths } from "../config";
import { readGguf } from "../voice-models/gguf";

type Found = { key: string; name: string; rate: number };

const headBytes = 64 * 1024;
const seen = new Map<string, { stamp: string; found: Found | null }>();

function readFacts(path: string): Found | null {
  const head = Buffer.alloc(headBytes);
  const file = openSync(path, "r");
  try {
    const { meta } = readGguf(head.subarray(0, readSync(file, head, 0, headBytes, 0)), true);
    const key = String(meta.get("rvc.base.key") ?? "");
    const rate = Number(meta.get("rvc.sample_rate"));
    if (meta.get("general.architecture") !== "rvc-base" || !/^[\w-]{1,40}$/.test(key) || !rvcRates.some((r) => r === rate)) return null;
    return { key, rate, name: String(meta.get("general.name") ?? key).slice(0, 60) };
  } catch {
    return null;
  } finally {
    closeSync(file);
  }
}

function filesIn(dir: string) {
  try {
    return readdirSync(dir).filter((n) => n.endsWith(".gguf"));
  } catch {
    return [];
  }
}

export function mergePretrained(list: Found[]): VoicePretrained[] {
  const out = new Map<string, VoicePretrained>();
  for (const { key, name, rate } of list) {
    const one = out.get(key) ?? { key, name, rates: [] };
    if (!one.rates.includes(rate)) one.rates = [...one.rates, rate].sort((a, b) => a - b);
    out.set(key, one);
  }
  const place = (key: string) => rvcPretrained.findIndex((p) => p.key === key) + 1 || 99;
  return [...out.values()].sort((a, b) => place(a.key) - place(b.key) || a.name.localeCompare(b.name));
}

export function installedPretrained(): VoicePretrained[] {
  const found = filesIn(paths.rvcBases).flatMap((name) => {
    const path = resolve(paths.rvcBases, name);
    const { size, mtimeMs } = statSync(path);
    const stamp = `${size}:${mtimeMs}`;
    let entry = seen.get(path);
    if (entry?.stamp !== stamp) seen.set(path, (entry = { stamp, found: readFacts(path) }));
    return entry.found ?? [];
  });
  return mergePretrained(found);
}

export const pretrainedKeys = (list: VoicePretrained[]) => list.flatMap((p) => [p.key, ...p.rates.map((r) => `${p.key}:${r}`)]);

export function fromKeys(keys: string[]): VoicePretrained[] {
  const found = keys.flatMap((k) => {
    const [key = "", rate] = k.split(":");
    return rate ? { key, rate: Number(rate), name: rvcPretrained.find((p) => p.key === key)?.name ?? key } : [];
  });
  return mergePretrained(found);
}

export const mergeLists = (lists: VoicePretrained[][]) => mergePretrained(lists.flat().flatMap((p) => p.rates.map((rate) => ({ key: p.key, name: p.name, rate }))));
