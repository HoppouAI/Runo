import { Hono } from "hono";
import type { RunoStatus } from "@runo/shared";
import type { AppContext } from "../context";
import { config } from "../config";
import { newServerKey, serverServing } from "../offload/serve";

export function engineRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/status", async (c) => {
    await ctx.engine.syncModels();
    return c.json(ctx.engine.status());
  });

  const serversView = () => ({ servers: ctx.engine.servers.status(), local: ctx.pipeline.localMaking(), serving: serverServing() });

  app.get("/servers", (c) => c.json(serversView()));

  app.post("/servers/check", async (c) => {
    await ctx.engine.servers.check();
    return c.json(serversView());
  });

  app.post("/servers/key", (c) => {
    if (!config.offload) return c.json({ error: "This computer was not started in server mode" }, 400);
    return c.json({ key: newServerKey(ctx) });
  });

  app.get("/logs", (c) => c.json({ lines: ctx.engine.recentLogs() }));

  const runoView = async (): Promise<RunoStatus> => ({
    ...ctx.runo.info(),
    engines: [
      { name: "ace", label: "ACE-Step", state: ctx.engine.status().state, message: ctx.engine.status().message },
      { name: "yue2", label: "YuE2", state: ctx.yue2.status().state, message: ctx.yue2.status().message },
      { name: "flash", label: "ACE Music Flash", state: ctx.flash.status().state, message: ctx.flash.status().message },
    ],
    ...(await ctx.runo.hardware()),
  });

  app.get("/runo", async (c) => c.json(await runoView()));

  app.get("/devices", async (c) => c.json({ devices: await ctx.runo.devices() }));

  app.post("/runo/stop", async (c) => {
    await ctx.runo.restartAll();
    return c.json(await runoView());
  });

  app.post("/runo/start", async (c) => {
    if (ctx.engine.status().state === "stopped") await ctx.engine.start();
    else await ctx.runo.start();
    return c.json(await runoView());
  });

  app.post("/runo/restart", async (c) => {
    const running = [ctx.engine, ctx.yue2, ctx.flash].filter((e) => e.isRunning());
    await ctx.runo.restartAll();
    await ctx.runo.start();
    for (const e of running) await e.start();
    return c.json(await runoView());
  });

  app.post("/free-memory", async (c) => c.json(await ctx.runo.freeMemory()));

  app.post("/start", async (c) => c.json(await ctx.engine.start()));

  app.post("/stop", async (c) => {
    await ctx.engine.stop();
    return c.json(ctx.engine.status());
  });

  app.post("/restart", async (c) => c.json(await ctx.engine.restart()));

  app.get("/yue2/status", (c) => c.json(ctx.yue2.status()));

  app.post("/yue2/start", async (c) => c.json(await ctx.yue2.start()));

  app.post("/yue2/stop", async (c) => {
    await ctx.yue2.stop();
    return c.json(ctx.yue2.status());
  });

  app.post("/yue2/restart", async (c) => c.json(await ctx.yue2.restart()));

  app.get("/flash/status", (c) => c.json(ctx.flash.status()));

  app.post("/flash/stop", async (c) => {
    await ctx.flash.stop();
    return c.json(ctx.flash.status());
  });

  return app;
}
