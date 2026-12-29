import { createReadStream, statSync } from "node:fs";
import { basename, extname, isAbsolute } from "node:path";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { z } from "zod";
import { studioFileExt, studioFileType, type StudioFileCheck } from "@runo/shared";
import type { AppContext } from "../context";
import { newId } from "../db/database";
import { atHome } from "../studio/at-home";
import { projectFile } from "../studio/project-file";
import { zipStream } from "../studio/zip-stream";
import { badRequest, notFound, parseBody } from "./validate";

const Handoff = z.object({ path: z.string().min(1).max(4000) });
const handoffMs = 5 * 60 * 1000;

const headers = (name: string, bytes: number) => ({
  "content-type": studioFileType,
  "content-length": String(bytes),
  "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
  "cache-control": "private, no-store",
});

export function studioFileRoutes(ctx: AppContext) {
  const app = new Hono();
  const waiting = new Map<string, { path: string; until: number }>();

  const make = (id: string) => {
    const project = ctx.studio.get(id) ?? notFound("project");
    ctx.studio.need(id, "export");
    ctx.studio.need(id, "copy");
    const made = projectFile(ctx, project);
    if (made.waiting) return badRequest("Some tracks are not ready yet, save the file once they are in");
    if (made.tooBig) return badRequest("That project has more than 4 GB of audio, which does not fit in one file");
    return made;
  };

  app.get("/projects/:id/file/check", (c) => {
    const { name, bytes, missing } = make(c.req.param("id"));
    return c.json({ name, bytes, missing } satisfies StudioFileCheck);
  });

  app.get("/projects/:id/file", (c) => {
    const { name, bytes, parts } = make(c.req.param("id"));
    return new Response(Readable.toWeb(Readable.from(zipStream(parts), { objectMode: false })) as ReadableStream, { headers: headers(name, bytes) });
  });

  app.post("/handoff", async (c) => {
    const { path } = await parseBody(c, Handoff);
    if (!atHome(c)) return badRequest("Files can only be opened this way on the computer that runs Runo");
    if (!isAbsolute(path) || extname(path).toLowerCase() !== studioFileExt || !statSync(path, { throwIfNoEntry: false })?.isFile()) return badRequest("That is not a .runo file");
    const now = Date.now();
    for (const [id, file] of waiting) if (file.until < now) waiting.delete(id);
    const id = newId();
    waiting.set(id, { path, until: now + handoffMs });
    return c.json({ id }, 201);
  });

  app.get("/handoff/:id", (c) => {
    const file = atHome(c) ? waiting.get(c.req.param("id")) : undefined;
    waiting.delete(c.req.param("id"));
    const size = file && file.until > Date.now() ? statSync(file.path, { throwIfNoEntry: false })?.size : undefined;
    if (!file || size === undefined) return notFound("file");
    return new Response(Readable.toWeb(createReadStream(file.path)) as ReadableStream, { headers: headers(basename(file.path), size) });
  });

  return app;
}
