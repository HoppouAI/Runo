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
    const engineChanged = before.backend !== after.backend || before.keepLoaded !== after.keepLoaded || before.decodeTile !== after.decodeTile;
    if (engineChanged && ctx.engine.isReady()) void ctx.engine.restart();
    const yue2Changed = engineChanged || before.yue2.kvQ8 !== after.yue2.kvQ8;
    if (yue2Changed && ctx.yue2.isReady()) void ctx.yue2.restart();
    return c.json(after);
  });

  return app;
}
