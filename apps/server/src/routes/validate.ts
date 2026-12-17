import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";
import type { Song } from "@runo/shared";
import { ensureLatent, LatentError, type LatentDeps } from "../engine/yue2/latent";

export async function parseBody<T>(c: Context, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HTTPException(400, { message: "invalid json body" });
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw new HTTPException(400, { message: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  return result.data;
}

export function parseQuery<T>(c: Context, schema: ZodType<T>): T {
  const result = schema.safeParse(c.req.query());
  if (!result.success) throw new HTTPException(400, { message: result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  return result.data;
}

export function notFound(what: string): never {
  throw new HTTPException(404, { message: `${what} not found` });
}

export function badRequest(message: string): never {
  throw new HTTPException(400, { message });
}

export function songLatent(deps: LatentDeps, song: Song) {
  return ensureLatent(deps, song).catch((err: unknown) => {
    if (err instanceof LatentError) badRequest(err.message);
    throw err;
  });
}
