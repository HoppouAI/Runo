import { randomBytes, timingSafeEqual } from "node:crypto";
import { networkInterfaces } from "node:os";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { FlashSettings, flashLmModels, serverBothHeader, serverFlashHeader, type ServerEngines, type ServerServing } from "@runo/shared";
import { config } from "../config";
import type { AppContext } from "../context";
import { yue2Parallel } from "../engine/yue2/run";
import { rvcReadyHere, voiceSetupHere } from "../engine/voice-ready";
import { flashInstalledLm, flashReady } from "../setup/flash-manifest";
import { yue2Ready } from "../setup/yue2-manifest";
import { installedPretrained, pretrainedKeys } from "../voice-training/pretrained";
import { ServedTrainings, serveTrainings } from "./trainings";
import { serveVoices } from "./voices";

type Target = "ace" | "flash";

const allowed: Record<Target, [string, RegExp][]> = {
  ace: [
    ["GET", /^\/(health|props|job)$/],
    ["POST", /^\/(job|vae|understand|align|separate|lm|synth)$/],
  ],
  flash: [
    ["GET", /^\/(health|props|job)$/],
    ["POST", /^\/(job|synth|encode|tokenize|describe|dehiss)$/],
  ],
};

const FlashLaunch = FlashSettings.pick({ bits: true, model: true, drafter: true }).partial();
const quietMs = 15000;
const heavy = /^\/(lm|synth|separate|understand|describe)$/;

function addresses(port: number) {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(`http://${a.address}:${port}`);
  }
  return out;
}

export function serverServing(): ServerServing {
  return { enabled: config.offload, port: config.offloadPort, addresses: config.offload ? addresses(config.offloadPort) : [] };
}

export function newServerKey(ctx: AppContext) {
  const key = randomBytes(24).toString("hex");
  ctx.settings.updateServer({ offloadServeKey: key });
  return key;
}

function sameKey(got: string, want: string) {
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function startServerMode(ctx: AppContext) {
  const key = ctx.settings.server().offloadServeKey.trim() || newServerKey(ctx);
  const app = new Hono();
  const used: Record<Target, number> = { ace: 0, flash: 0 };
  const quiet = (target: Target) => Date.now() - used[target] > quietMs;
  let gate: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = gate.then(fn, fn);
    gate = next.catch(() => undefined);
    return next;
  };

  const readyAce = (swap: boolean) =>
    inTurn(async () => {
      if (swap && ctx.flash.isRunning() && quiet("flash")) await ctx.flash.stop();
      if (ctx.engine.isReady()) return "";
      await ctx.engine.start();
      return ctx.engine.isReady() ? "" : ctx.engine.status().message || "The engine on that server is not running";
    });

  const readyFlash = (launch: string | undefined, swap: boolean) =>
    inTurn(async () => {
      let wanted: ReturnType<typeof FlashLaunch.safeParse> | null = null;
      try {
        wanted = launch ? FlashLaunch.safeParse(JSON.parse(launch)) : null;
      } catch {
        wanted = null;
      }
      if (wanted?.success) {
        const now = ctx.settings.server().flash;
        const next = { ...now, ...wanted.data };
        if (JSON.stringify(now) !== JSON.stringify(next)) {
          ctx.settings.updateServer({ flash: next });
          if (ctx.flash.isRunning() && quiet("flash")) await ctx.flash.stop();
        }
      }
      if (ctx.flash.isReady()) return "";
      if (swap && ctx.engine.isRunning() && quiet("ace")) await ctx.engine.stop();
      await ctx.flash.start();
      return ctx.flash.isReady() ? "" : ctx.flash.status().message || "ACE Music Flash on that server is not running";
    });

  app.use("*", async (c, next) => {
    const want = ctx.settings.server().offloadServeKey.trim();
    const got = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!want || !sameKey(got, want)) return c.json({ error: "Wrong server key" }, 401);
    await next();
  });

  app.get("/engines", (c) => c.json({ flash: flashReady(), flashLm: flashLmModels.filter((m) => flashInstalledLm(m).length > 0), yue2Render: flashReady() && yue2Ready(), voice: voiceSetupHere(ctx.engine) === "ready", rvc: rvcReadyHere(ctx.engine), train: ctx.voiceTrainings.toolkit.state() === "ready", further: ctx.voiceTrainings.toolkit.further(), trainRvc: ctx.voiceTrainings.toolkit.rvc() ? pretrainedKeys(installedPretrained()) : [] } satisfies ServerEngines));

  let songAt = 0;
  const songs = () => Date.now() - songAt < quietMs;
  const trainings = new ServedTrainings(ctx, () => !songs());
  const room = async () => {
    songAt = Date.now();
    await trainings.room();
  };
  serveTrainings(app, trainings);
  serveVoices(app, ctx, { room, touch: () => (songAt = used.ace = Date.now()) });

  const readyYue2 = async () => {
    if (ctx.yue2.isReady()) return true;
    if (!yue2Ready()) return false;
    await ctx.yue2.start().catch(() => undefined);
    return ctx.yue2.isReady();
  };

  const synthBody = async (raw: string) => {
    let body: { renderer?: string; yue2?: unknown };
    try {
      body = JSON.parse(raw) as typeof body;
    } catch {
      return raw;
    }
    if (body.renderer !== "yue2" || (await readyYue2())) return raw;
    console.warn("server mode: yue2 could not start, this song renders with flash's own renderer");
    delete body.renderer;
    delete body.yue2;
    return JSON.stringify(body);
  };

  app.all("*", async (c) => {
    const method = c.req.method;
    const target: Target = c.req.path.startsWith("/flash/") ? "flash" : "ace";
    const path = target === "flash" ? c.req.path.slice(6) : c.req.path;
    if (!allowed[target].some(([m, re]) => m === method && re.test(path))) return c.json({ error: "Not available in server mode" }, 404);
    const work = method === "POST" && path !== "/job";
    const swap = work && (path === "/synth" || path === "/lm") && c.req.header(serverBothHeader) !== "1" && !yue2Parallel(ctx);
    const asks = target === "flash" && path === "/props";
    if (target === "flash" && !work && !asks && !ctx.flash.isReady()) return c.json({ error: "ACE Music Flash on that server is not running" }, 503);
    if (work || path === "/job") used[target] = Date.now();
    if (method === "POST" && heavy.test(path)) await room();
    else if (path === "/job" && songs()) songAt = Date.now();
    const problem = target === "flash" ? (work || asks ? await readyFlash(c.req.header(serverFlashHeader), swap) : "") : await readyAce(swap);
    if (problem) return c.json({ error: problem }, 503);
    if (work || path === "/job") used[target] = Date.now();
    const base = target === "flash" ? ctx.flash.baseUrl() : ctx.engine.baseUrl();
    const search = new URL(c.req.url).search;
    const type = c.req.header("content-type");
    const json = target === "flash" && path === "/synth" && (type ?? "").includes("json") ? await synthBody(await c.req.text()) : null;
    let res: Response;
    try {
      res = await fetch(`${base}${path}${search}`, {
        method,
        headers: type ? { "content-type": type } : undefined,
        body: method === "GET" ? undefined : (json ?? c.req.raw.body),
        duplex: "half",
        signal: c.req.raw.signal,
      } as RequestInit);
    } catch {
      return c.json({ error: "The engine on that server did not answer" }, 502);
    }
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream" } });
  });

  process.once("exit", () => trainings.close());
  serve({ fetch: app.fetch, port: config.offloadPort, hostname: "0.0.0.0" }, (info) => {
    const where = addresses(info.port);
    console.log(`server mode on port ${info.port}${where.length ? `, other computers can reach it at ${where.join(" or ")}` : ""}`);
    console.log(`server key: ${key}`);
  }).on("error", (err) => console.error(`server mode could not start: ${err.message}`));
}
