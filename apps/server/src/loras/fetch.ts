import { basename, resolve } from "node:path";
import type { DownloadItem } from "@opensuno/shared";
import { config } from "../config";
import { LoraImportError, safeLoraName } from "./import";

type TreeEntry = { type: "file" | "directory"; path: string; size?: number; lfs?: { size: number } };
type Target = { kind: "file"; url: string; name: string; bytes: number } | { kind: "repo"; repo: string; rev: string; sub: string };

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
    return { kind: "file", url: `https://huggingface.co/${repo}/resolve/${rev}/${rest}`, name: basename(rest), bytes: 0 };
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

function folderItems(repo: string, rev: string, entries: TreeEntry[], folder: string): DownloadItem[] {
  const dir = resolve(config.adaptersDir, folder);
  const wanted = entries.filter((e) => e.type === "file" && ["adapter_model.safetensors", "adapter_config.json"].includes(basename(e.path)));
  return wanted.map((e) => item(`lora:${folder}/${basename(e.path)}`, `${folder} (${basename(e.path)})`, fileUrl(repo, rev, e.path), resolve(dir, basename(e.path)), e.lfs?.size ?? e.size ?? 0));
}

export async function planLoraDownloads(source: string): Promise<DownloadItem[]> {
  const target = parseSource(source);
  if (target.kind === "file") {
    const name = safeLoraName(target.name);
    return [item(`lora:${name}`, name, target.url, resolve(config.adaptersDir, name), 0)];
  }
  const entries = await listTree(target.repo, target.rev, target.sub);
  const repoName = safeLoraName(target.sub ? basename(target.sub) : (target.repo.split("/")[1] ?? target.repo));
  if (entries.some((e) => e.type === "file" && basename(e.path) === "adapter_model.safetensors")) return folderItems(target.repo, target.rev, entries, repoName);
  const loose = entries.filter((e) => e.type === "file" && e.path.toLowerCase().endsWith(".safetensors"));
  if (loose.length > 0) {
    return loose.map((e) => {
      const name = safeLoraName(basename(e.path));
      return item(`lora:${name}`, name, fileUrl(target.repo, target.rev, e.path), resolve(config.adaptersDir, name), e.lfs?.size ?? e.size ?? 0);
    });
  }
  const dirs = entries.filter((e) => e.type === "directory").slice(0, 10);
  const nested = await Promise.all(dirs.map(async (d) => folderItems(target.repo, target.rev, await listTree(target.repo, target.rev, d.path), safeLoraName(basename(d.path)))));
  const items = nested.flat();
  if (items.length === 0) throw new LoraImportError("No LoRA files found there, the repo needs a .safetensors file or a folder with adapter_model.safetensors");
  return items;
}
