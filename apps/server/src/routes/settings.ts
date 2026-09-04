import { Hono } from "hono";
import { SettingsPatch } from "@opensuno/shared";
import type { AppContext } from "../context";
import { parseBody } from "./validate";

export function settingsRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.settings.get()));

  app.put("/", async (c) => {
    const patch = await parseBody(c, SettingsPatch);
    const before = ctx.settings.get();
    const after = ctx.settings.update(patch);
    const engineChanged = before.backend !== after.backend || before.keepLoaded !== after.keepLoaded;
    if (engineChanged && ctx.engine.isReady()) void ctx.engine.restart();
    return c.json(after);
  });

  return app;
}
