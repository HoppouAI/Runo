import { unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { config } from "../config";
import type { AppContext } from "../context";
import { findCustomModel, listCustomLms, listCustomModels } from "../setup/custom-models";
import { badRequest, notFound } from "./validate";

export function customModelRoutes(ctx: AppContext) {
  const app = new Hono();
  const names = () => new Map(ctx.loras.list().map((l) => [l.id, l.name]));

  app.get("/", (c) => c.json(listCustomModels(names())));

  app.delete("/:file", async (c) => {
    const model = findCustomModel(c.req.param("file"));
    if (!model) return notFound("Model");
    if (ctx.engine.isBusy()) return badRequest("Wait for the current song to finish, the engine may be using this model");
    await ctx.engine.stop();
    try {
      unlinkSync(resolve(config.modelsDir, model.file));
    } finally {
      ctx.settings.clearEverywhere("customModel", model.file);
      ctx.engine.modelsChanged();
    }
    return c.json(listCustomModels(names()));
  });

  return app;
}

export function customLmRoutes() {
  const app = new Hono();
  app.get("/", (c) => c.json(listCustomLms()));
  return app;
}
