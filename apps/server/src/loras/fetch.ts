import { basename, resolve } from "node:path";
import type { DownloadItem } from "@opensuno/shared";
import { config } from "../config";
import { LoraImportError, safeLoraName } from "./import";

type TreeEntry = { type: "file" | "directory"; path: string; size?: number; lfs?: { size: number } };
type Target = { kind: "file"; repo: string; rev: string; path: string } | { kind: "repo"; repo: string; rev: string; sub: string };

const hosts = new Set(["huggingface.co", "www.huggingface.co", "hf.co"]);

function parseSource(source: string): Target {
  const text = source.trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(text)) return { kind: "repo", repo: text, rev: "main", sub: "" };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new LoraImportError("Paste a HuggingFace link or an owner/repo name");
  }
  if (!hosts.has(url.hostname) || (url.protocol !== "https:" && url.protocol !== "http:")) throw new LoraImportError("Only HuggingFace links are supported here");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) throw new LoraImportError("That link does not point at a HuggingFace repo");
  const repo = `${parts[0]}/${parts[1]}`;
  const verb = parts[2];
  const rev = parts[3] ?? "main";
  const rest = parts.slice(4).map(decodeURIComponent).join("/");
  if ((verb === "resolve" || verb === "blob") && rest.toLowerCase().endsWith(".safetensors")) {
    return { kind: "file", repo, rev, path: rest };
  }
  if (verb === "tree" || verb === "resolve" || verb === "blob") return { kind: "repo", repo, rev, sub: rest };
  return { kind: "repo", repo, rev: "main", sub: "" };
}

async function listTree(repo: string, rev: string, sub: string): Promise<TreeEntry[]> {
  const path = sub ? `/${sub.split("/").map(encodeURIComponent).join("/")}` : "";
  const res = await fetch(`https://huggingface.co/api/models/${repo}/tree/${encodeURIComponent(rev)}${path}`, { signal: AbortSignal.timeout(15000) });
  if (res.status === 404) throw new LoraImportError("HuggingFace has no repo at that address");
  if (res.status === 401 || res.status === 403) throw new LoraImportError("That repo is gated or private, download it by hand and drop it in the LoRAs folder");
  if (!res.ok) throw new LoraImportError(`HuggingFace answered ${res.status}`);
  return (await res.json()) as TreeEntry[];
}

function item(id: string, label: string, url: string, dest: string, bytes: number): DownloadItem {
  return { id, label, url, dest, bytes, received: 0, state: "pending", error: "" };
}

function fileUrl(repo: string, rev: string, path: string) {
  return `https://huggingface.co/${repo}/resolve/${encodeURIComponent(rev)}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

function folderItems(repo: string, rev: string, weights: TreeEntry, cfg: TreeEntry | undefined, folder: string): DownloadItem[] {
  const dir = resolve(config.adaptersDir, folder);
  const items = [item(`lora:${folder}/adapter_model.safetensors`, `${folder} (weights)`, fileUrl(repo, rev, weights.path), resolve(dir, "adapter_model.safetensors"), weights.lfs?.size ?? weights.size ?? 0)];
  if (cfg) items.push(item(`lora:${folder}/adapter_config.json`, `${folder} (config)`, fileUrl(repo, rev, cfg.path), resolve(dir, "adapter_config.json"), cfg.size ?? 0));
  return items;
}

const genericNames = /^(model|adapter_model|pytorch_lora_weights|adapter|lora|weights|diffusion_pytorch_model)\.safetensors$/i;
const genericDirs = new Set(["adapter", "adapters", "final", "lora", "loras", "best", "weights", "checkpoint", "model", "output"]);

function stemOf(path: string) {
  return basename(path)
    .replace(/\.safetensors$/i, "")
    .replace(/_*adapter_model$/i, "")
    .replace(/_+$/, "");
}

function unitItems(repo: string, rev: string, entries: TreeEntry[], name: string): DownloadItem[] {
  const files = entries.filter((e) => e.type === "file");
  const safetensors = files.filter((e) => e.path.toLowerCase().endsWith(".safetensors"));
  if (safetensors.length === 0) return [];
  const root = files.find((e) => basename(e.path) === "adapter_model.safetensors");
  const cfg = files.find((e) => basename(e.path) === "adapter_config.json");
  const nameFor = (e: TreeEntry, index: number) => {
    if (e === root || safetensors.length === 1) return name;
    const stem = stemOf(e.path);
    if (genericNames.test(basename(e.path)) || !stem) return `${name} ${index + 1}`;
    return root ? `${name} ${stem}` : stem;
  };
  if (cfg) return safetensors.flatMap((e, i) => folderItems(repo, rev, e, cfg, safeLoraName(nameFor(e, i))));
  return safetensors.map((e, i) => {
    const file = `${safeLoraName(nameFor(e, i))}.safetensors`;
    return item(`lora:${file}`, file, fileUrl(repo, rev, e.path), resolve(config.adaptersDir, file), e.lfs?.size ?? e.size ?? 0);
  });
}

const skipDirs = new Set(["assets", "images", "samples", "sample", "demos", "demo", "audio", "__pycache__", ".github"]);

async function fileItems(repo: string, rev: string, path: string): Promise<DownloadItem[]> {
  const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  let siblings: TreeEntry[] = [];
  try {
    siblings = await listTree(repo, rev, parent);
  } catch {
    siblings = [];
  }
  const weights = siblings.find((e) => e.path === path) ?? { type: "file" as const, path };
  const cfg = siblings.find((e) => basename(e.path) === "adapter_config.json");
  if (cfg) {
    const stem = stemOf(path);
    const fallback = basename(parent) || repo.split("/")[1] || repo;
    return folderItems(repo, rev, weights, cfg, safeLoraName(genericNames.test(basename(path)) || !stem ? fallback : stem));
  }
  const name = safeLoraName(basename(path));
  return [item(`lora:${name}`, name, fileUrl(repo, rev, path), resolve(config.adaptersDir, name), weights.lfs?.size ?? weights.size ?? 0)];
}

export async function planLoraDownloads(source: string): Promise<DownloadItem[]> {
  const target = parseSource(source);
  if (target.kind === "file") return fileItems(target.repo, target.rev, target.path);
  const entries = await listTree(target.repo, target.rev, target.sub);
  const repoShort = target.repo.split("/")[1] ?? target.repo;
  const subName = target.sub ? basename(target.sub) : "";
  const repoName = safeLoraName(subName && !genericDirs.has(subName.toLowerCase()) ? `${repoShort} ${subName}` : repoShort);
  const rootItems = unitItems(target.repo, target.rev, entries, repoName);
  if (rootItems.length > 0) return rootItems;
  const dirs = entries.filter((e) => e.type === "directory" && !skipDirs.has(basename(e.path).toLowerCase())).slice(0, 16);
  const trees = await Promise.all(dirs.map(async (d) => ({ dir: d, entries: await listTree(target.repo, target.rev, d.path) })));
  const found = trees.filter((t) => t.entries.some((e) => e.type === "file" && e.path.toLowerCase().endsWith(".safetensors")));
  const items = found.flatMap((t) => unitItems(target.repo, target.rev, t.entries, found.length === 1 ? repoName : safeLoraName(`${repoName} ${basename(t.dir.path)}`)));
  if (items.length === 0) throw new LoraImportError("No LoRA files found there, the repo needs a .safetensors file or a folder with adapter_model.safetensors");
  return items;
}
