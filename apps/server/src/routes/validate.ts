import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";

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
