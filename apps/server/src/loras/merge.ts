import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { LoraMergeResult, type LoraMergeRequest, type LoraMergeResult as MergeResult } from "@runo/shared";
import { config } from "../config";
import { helperCommand } from "../setup/python-env";
import { LoraImportError } from "./import";
import type { ScannedLora } from "./scan";

const script = resolve(import.meta.dirname, "../../python/merge_lora.py");

function run(helper: { cmd: string; args: string[] }, spec: string) {
  return new Promise<string>((done, fail) => {
    const child = spawn(helper.cmd, [...helper.args, "--spec", spec], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e) => fail(new LoraImportError(`Could not start the Python helper: ${e.message}`)));
    child.on("close", (code) => {
      const stdout = Buffer.concat(out).toString("utf8").trim();
      if (code === 0 && stdout) return done(stdout);
      const stderr = Buffer.concat(err).toString("utf8").trim();
      fail(new LoraImportError(stdout || stderr.split("\n").slice(-4).join("\n") || `The merge exited with code ${code}`));
    });
  });
}

export async function mergeLoras(req: LoraMergeRequest, resolveLora: (id: string) => ScannedLora | null): Promise<MergeResult> {
  const helper = await helperCommand(script);
  if (!helper) throw new LoraImportError("The Python helpers are not installed. Run setup again from Settings and it downloads them.");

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
    const raw = await run(helper, spec);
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
