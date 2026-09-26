import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { homedir } from "node:os";
import { LoraMergeResult, type LoraMergeRequest, type LoraMergeResult as MergeResult } from "@opensuno/shared";
import { config } from "../config";
import { LoraImportError } from "./import";
import type { ScannedLora } from "./scan";

const script = resolve(import.meta.dirname, "../../python/merge_lora.py");

function uvCandidates() {
  const exe = process.platform === "win32" ? "uv.exe" : "uv";
  const local = [resolve(config.binDir, exe), resolve(homedir(), ".local", "bin", exe), resolve(homedir(), ".cargo", "bin", exe)];
  const onPath = (process.env.PATH ?? "").split(delimiter).filter(Boolean).map((dir) => resolve(dir, exe));
  return [...local, ...onPath];
}

export function findUv() {
  return uvCandidates().find((p) => existsSync(p)) ?? null;
}

function run(uv: string, spec: string) {
  return new Promise<string>((done, fail) => {
    const child = spawn(uv, ["run", "--quiet", "--script", script, "--spec", spec], { stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e) => fail(new LoraImportError(`Could not start uv: ${e.message}`)));
    child.on("close", (code) => {
      const stdout = Buffer.concat(out).toString("utf8").trim();
      if (code === 0 && stdout) return done(stdout);
      const stderr = Buffer.concat(err).toString("utf8").trim();
      fail(new LoraImportError(stdout || stderr.split("\n").slice(-4).join("\n") || `The merge exited with code ${code}`));
    });
  });
}

export async function mergeLoras(req: LoraMergeRequest, resolveLora: (id: string) => ScannedLora | null): Promise<MergeResult> {
  const uv = findUv();
  if (!uv) throw new LoraImportError("uv was not found. Install it from astral.sh/uv so merging can run its Python helper.");

  const inputs = req.inputs.map((part) => {
    const found = resolveLora(part.id);
    if (!found) throw new LoraImportError(`${part.id} is no longer in the adapters folder`);
    if (found.layout === "folder") return { path: join(found.path, "adapter_model.safetensors"), config: join(found.path, "adapter_config.json"), weight: part.weight / 100 };
    return { path: found.path, weight: part.weight / 100 };
  });

  const families = new Set(req.inputs.map((p) => resolveLora(p.id)?.family).filter((f) => f && f !== "unknown"));
  if (families.size > 1) throw new LoraImportError("Those LoRAs were made for different sound models, pick ones from the same family");

  const safe = req.name.replace(/[^\w\-. ]+/g, "").trim();
  if (!safe) throw new LoraImportError("Give the merge a name using letters or numbers");
  const id = `${safe}.safetensors`;
  const dest = resolve(config.adaptersDir, id);
  if (existsSync(dest)) throw new LoraImportError(`${id} already exists, pick another name`);

  const spec = JSON.stringify({ inputs, out: dest, mode: req.mode, rank: req.rank, name: safe });
  try {
    const raw = await run(uv, spec);
    const last = raw.split("\n").filter(Boolean).pop() ?? "";
    const parsed = JSON.parse(last) as { ok?: boolean; error?: string };
    if (!parsed.ok) throw new LoraImportError(parsed.error || "The merge failed");
    return LoraMergeResult.parse({ ...parsed, id });
  } catch (err) {
    await rm(dest, { force: true });
    if (err instanceof LoraImportError) throw err;
    if (err instanceof SyntaxError) throw new LoraImportError("The merge helper returned something unreadable");
    throw err;
  }
}
