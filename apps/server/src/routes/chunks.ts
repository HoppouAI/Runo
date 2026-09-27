import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { currentUserId } from "../auth/scope";
import { ChunkError, chunkUploads, maxChunkBody } from "../uploads/chunks";
import { badRequest, parseBody } from "./validate";

async function guarded(c: Context, fn: () => Promise<Response> | Response) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ChunkError) return c.json({ error: err.message, received: err.received }, err.status);
    throw err;
  }
}

const OpenBody = z.object({ name: z.string().trim().min(1).max(255), size: z.number().int().positive() });

export function chunkRoutes() {
  const app = new Hono();

  app.post("/", async (c) => {
    const body = await parseBody(c, OpenBody);
    return guarded(c, () => c.json(chunkUploads().open(currentUserId(), body.name, body.size), 201));
  });

  app.put("/:id", bodyLimit({ maxSize: maxChunkBody, onError: (c) => c.json({ error: "That part is too big" }, 413) }), async (c) => {
    const offset = Number(c.req.query("offset"));
    if (!Number.isInteger(offset) || offset < 0) return badRequest("offset is required");
    const body = c.req.raw.body;
    if (!body) return badRequest("The part was empty");
    return guarded(c, async () => c.json({ received: await chunkUploads().append(c.req.param("id"), currentUserId(), offset, body) }));
  });

  app.delete("/:id", (c) => {
    chunkUploads().cancel(c.req.param("id"), currentUserId());
    return c.json({ ok: true });
  });

  return app;
}

export function takeChunk(id: string) {
  try {
    return chunkUploads().take(id, currentUserId());
  } catch (err) {
    if (err instanceof ChunkError) throw new HTTPException(err.status, { message: err.message });
    throw err;
  }
}
