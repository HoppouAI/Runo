import { randomBytes, timingSafeEqual } from "node:crypto";
import { networkInterfaces } from "node:os";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import type { OffloadServing } from "@opensuno/shared";
import { config } from "../config";
import type { AppContext } from "../context";

const allowed: [string, RegExp][] = [
  ["GET", /^\/(health|props|job)$/],
  ["POST", /^\/(job|vae|understand|align|separate)$/],
];

function addresses(port: number) {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(`http://${a.address}:${port}`);
  }
  return out;
}

export function offloadServing(): OffloadServing {
  return { enabled: config.offload, port: config.offloadPort, addresses: config.offload ? addresses(config.offloadPort) : [] };
}

export function newOffloadKey(ctx: AppContext) {
  const key = randomBytes(24).toString("hex");
  ctx.settings.updateServer({ offloadServeKey: key });
  return key;
}

function sameKey(got: string, want: string) {
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function startOffloadServer(ctx: AppContext) {
  const key = ctx.settings.server().offloadServeKey.trim() || newOffloadKey(ctx);
  const app = new Hono();

  app.use("*", async (c, next) => {
    const want = ctx.settings.server().offloadServeKey.trim();
    const got = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!want || !sameKey(got, want)) return c.json({ error: "Wrong offload key" }, 401);
    await next();
  });

  app.all("*", async (c) => {
    const method = c.req.method;
    if (!allowed.some(([m, re]) => m === method && re.test(c.req.path))) return c.json({ error: "Not available on an offload server" }, 404);
    if (!ctx.engine.isReady()) {
      await ctx.engine.start();
      if (!ctx.engine.isReady()) return c.json({ error: ctx.engine.status().message || "The engine on the offload server is not running" }, 503);
    }
    const search = new URL(c.req.url).search;
    const type = c.req.header("content-type");
    let res: Response;
    try {
      res = await fetch(`${ctx.engine.baseUrl()}${c.req.path}${search}`, {
        method,
        headers: type ? { "content-type": type } : undefined,
        body: method === "GET" ? undefined : c.req.raw.body,
        duplex: "half",
        signal: c.req.raw.signal,
      } as RequestInit);
    } catch {
      return c.json({ error: "The engine on the offload server did not answer" }, 502);
    }
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream" } });
  });

  serve({ fetch: app.fetch, port: config.offloadPort, hostname: "0.0.0.0" }, (info) => {
    const where = addresses(info.port);
    console.log(`offload server on port ${info.port}${where.length ? `, other computers can reach it at ${where.join(" or ")}` : ""}`);
    console.log(`offload key: ${key}`);
  }).on("error", (err) => console.error(`offload server could not start: ${err.message}`));
}
