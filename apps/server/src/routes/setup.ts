import { Hono } from "hono";
import { SetupPlan, embeddingFile, vaeFile, type ModelTier, type SetupState } from "@opensuno/shared";
import type { AppContext } from "../context";
import { parseBody } from "./validate";
import { coreModelsInstalled, engineInstalled, installedLmSizes, installedTiers, modelInstalled, planItems } from "../setup/manifest";

export function setupRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/state", (c) => {
    const state: SetupState = {
      engineInstalled: engineInstalled(),
      coreModelsInstalled: coreModelsInstalled(),
      installedTiers: installedTiers(),
      installedLm: installedLmSizes(),
      embeddingInstalled: modelInstalled(embeddingFile),
      vaeInstalled: modelInstalled(vaeFile),
      downloads: ctx.downloader.items(),
      downloading: ctx.downloader.active(),
    };
    return c.json(state);
  });

  app.post("/plan", async (c) => {
    const plan = await parseBody(c, SetupPlan);
    const items = planItems(plan);
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(items);
    ctx.settings.update({ backend: plan.backend, lmSize: plan.lm, modelTier: pickDefaultTier(plan.tiers) });
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/cancel", (c) => {
    ctx.downloader.cancel();
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/models", async (c) => {
    const body = await parseBody(c, SetupPlan.pick({ tiers: true }).partial().extend({ lm: SetupPlan.shape.lm.optional() }));
    const plan = { backend: ctx.settings.get().backend, tiers: body.tiers ?? [], lm: body.lm ?? ctx.settings.get().lmSize };
    const wanted = planItems(plan).filter((i) => i.id.startsWith("model:"));
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(wanted);
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/finish", async (c) => {
    ctx.engine.refreshInstallState();
    const status = ctx.settings.get().autoStartEngine ? await ctx.engine.start() : ctx.engine.status();
    return c.json(status);
  });

  return app;
}

function pickDefaultTier(tiers: ModelTier[]): ModelTier {
  const order: ModelTier[] = ["fast", "xl-fast", "xl-blend", "quality", "xl-quality", "studio", "xl-studio"];
  return order.find((t) => tiers.includes(t)) ?? "fast";
}
