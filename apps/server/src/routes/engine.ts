import { Hono } from "hono";
import type { AppContext } from "../context";

export function engineRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/status", async (c) => {
    await ctx.engine.syncModels();
    return c.json(ctx.engine.status());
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

  return app;
}
