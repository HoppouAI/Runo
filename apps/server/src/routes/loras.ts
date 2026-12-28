import { createWriteStream, existsSync, unlinkSync } from "node:fs";
import { extname, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { LoraFetchRequest, LoraMergeRequest, LoraPatch, type LoraList } from "@runo/shared";
import type { AppContext } from "../context";
import { paths } from "../config";
import { newId } from "../db/database";
import { LoraImportError } from "../loras/import";
import { badRequest, notFound, parseBody } from "./validate";
import { takeChunk } from "./chunks";
import { moveFile } from "../uploads/chunks";

const maxBytes = 4 * 1024 * 1024 * 1024;

export function loraRoutes(ctx: AppContext) {
  const app = new Hono();

  const listing = (): LoraList => ({ loras: ctx.loras.list(), folder: ctx.loras.folder() });

  app.get("/", (c) => c.json(listing()));

  app.post("/rescan", (c) => {
    ctx.loras.rescan();
    return c.json(listing());
  });

  app.post("/upload", bodyLimit({ maxSize: maxBytes, onError: (c) => c.json({ error: "That file is over 4 GB" }, 413) }), async (c) => {
    const chunkId = c.req.query("chunk");
    const chunk = chunkId ? takeChunk(chunkId) : null;
    const name = chunk ? chunk.name : String(c.req.query("name") ?? "").trim();
    const ext = extname(name).toLowerCase();
    if (![".safetensors", ".zip"].includes(ext)) {
      if (chunk) unlinkSync(chunk.path);
      return badRequest("Pick a .safetensors file or a zip of a LoRA folder");
    }
    const body = c.req.raw.body;
    if (!chunk && !body) return badRequest("The upload was empty");
    const tmp = resolve(paths.tmp, `${newId()}${ext}`);
    try {
      if (chunk) await moveFile(chunk.path, tmp);
      else await pipeline(Readable.fromWeb(body as never), createWriteStream(tmp));
      const ids = ctx.loras.importUpload(tmp, name);
      return c.json({ ids, ...listing() }, 201);
    } catch (err) {
      if (existsSync(tmp)) unlinkSync(tmp);
      if (err instanceof LoraImportError) return badRequest(err.message);
      throw err;
    }
  });

  app.post("/fetch", async (c) => {
    const body = await parseBody(c, LoraFetchRequest);
    try {
      const items = await ctx.loras.fetch(body.source);
      return c.json({ items }, 202);
    } catch (err) {
      if (err instanceof LoraImportError) return badRequest(err.message);
      throw err;
    }
  });

  app.get("/merge", (c) => c.json({ available: ctx.loras.canMerge() }));

  app.post("/merge", async (c) => {
    const body = await parseBody(c, LoraMergeRequest);
    if (new Set(body.inputs.map((i) => i.id)).size !== body.inputs.length) return badRequest("Pick a different LoRA for each slot");
    try {
      const result = await ctx.loras.merge(body);
      return c.json({ ...result, ...listing() }, 201);
    } catch (err) {
      if (err instanceof LoraImportError) return badRequest(err.message);
      throw err;
    }
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const found = ctx.loras.find(id);
    if (!found) return notFound("LoRA");
    const patch = await parseBody(c, LoraPatch);
    if (patch.family && !found.family.startsWith("flash")) return badRequest("Only Flash LoRAs can switch between the composer and the DiT");
    return c.json(ctx.loras.update(id, { name: patch.name?.trim(), notes: patch.notes?.trim(), favorite: patch.favorite, family: patch.family }));
  });

  app.delete("/:id", (c) => {
    const id = c.req.param("id");
    if (!ctx.loras.find(id)) return notFound("LoRA");
    ctx.loras.remove(id);
    return c.json({ ok: true });
  });

  return app;
}
