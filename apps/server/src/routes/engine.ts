import { Hono } from "hono";
import type { AppContext } from "../context";

export function engineRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/status", (c) => c.json(ctx.engine.status()));

  app.get("/logs", (c) => c.json({ lines: ctx.engine.recentLogs() }));

  app.post("/start", async (c) => c.json(await ctx.engine.start()));

  app.post("/stop", async (c) => {
    await ctx.engine.stop();
    return c.json(ctx.engine.status());
  });

  app.post("/restart", async (c) => c.json(await ctx.engine.restart()));

  return app;
}
