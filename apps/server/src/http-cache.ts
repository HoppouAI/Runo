import { createHash } from "node:crypto";
import type { MiddlewareHandler } from "hono";

export const jsonEtag: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.req.method !== "GET" || c.res.status !== 200 || !c.res.headers.get("content-type")?.includes("application/json")) return;
  const body = new Uint8Array(await c.res.clone().arrayBuffer());
  const tag = `W/"${createHash("sha1").update(body).digest("base64url")}"`;
  c.res.headers.set("etag", tag);
  if (!c.res.headers.has("cache-control")) c.res.headers.set("cache-control", "private, no-cache");
  const match = c.req.header("if-none-match");
  if (!match || !match.split(",").some((t) => t.trim() === tag)) return;
  c.res = new Response(null, { status: 304 });
  c.res.headers.delete("content-length");
};

export const noStoreErrors: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.res.status >= 400) c.res.headers.set("cache-control", "no-store");
};

export const immutableAssets: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.res.status === 200) c.res.headers.set("cache-control", "public, max-age=31536000, immutable");
};
