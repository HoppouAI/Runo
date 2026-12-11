import { Hono } from "hono";
import type { AppContext } from "../context";
import { config } from "../config";
import { newOffloadKey, offloadServing } from "../offload/serve";

export function engineRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/status", async (c) => {
    await ctx.engine.syncModels();
    return c.json(ctx.engine.status());
  });

  const offloadView = () => ({ status: ctx.engine.offload.status(), serving: offloadServing() });

  app.get("/offload", (c) => c.json(offloadView()));

  app.post("/offload/check", async (c) => {
    await ctx.engine.offload.check();
    return c.json(offloadView());
  });

  app.post("/offload/key", (c) => {
    if (!config.offload) return c.json({ error: "This server is not running as an offload server" }, 400);
    return c.json({ key: newOffloadKey(ctx) });
  });

  app.get("/logs", (c) => c.json({ lines: ctx.engine.recentLogs() }));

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
