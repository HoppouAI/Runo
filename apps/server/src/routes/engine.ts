import { Hono } from "hono";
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
