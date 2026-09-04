import { Hono } from "hono";
import { Settings } from "@opensuno/shared";
import type { AppContext } from "../context";
import { parseBody } from "./validate";

export function settingsRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.settings.get()));

  app.put("/", async (c) => {
    const patch = await parseBody(c, Settings.partial());
    return c.json(ctx.settings.update(patch));
  });

  return app;
}
