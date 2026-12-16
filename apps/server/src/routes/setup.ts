import { Hono } from "hono";
import { SetupPlan, vaeFile, type ModelTier, type SetupState } from "@runo/shared";
import type { AppContext } from "../context";
import { parseBody } from "./validate";
import { coreModelsInstalled, embeddingInstalled, engineInstalled, installedLmSizes, installedQualities, installedTiers, modelInstalled, planItems } from "../setup/manifest";
import { qualityOptions } from "../setup/availability";
import { detectHardware } from "../setup/hardware";
import { currentUserId } from "../auth/scope";

export function setupRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/state", (c) => {
    const state: SetupState = {
      engineInstalled: engineInstalled(),
      coreModelsInstalled: coreModelsInstalled(),
      installedTiers: installedTiers(),
      installedLm: installedLmSizes(),
      embeddingInstalled: embeddingInstalled(),
      vaeInstalled: modelInstalled(vaeFile),
      downloads: ctx.downloader.items(),
      downloading: ctx.downloader.active(),
      qualityOptions: qualityOptions(),
      installedQualities: installedQualities(),
    };
    return c.json(state);
  });

  app.get("/hardware", async (c) => c.json(await detectHardware()));

  app.post("/plan", async (c) => {
    const plan = await parseBody(c, SetupPlan);
    const items = planItems(plan);
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(items);
    ctx.settings.resetPrefs(currentUserId(), ["modelTier"]);
    ctx.settings.updateServer({
      backend: plan.backend,
      lmSize: plan.lm,
      modelTier: pickDefaultTier(plan.tiers),
      modelQuality: plan.modelQuality,
      lmQuality: plan.lmQuality,
    });
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/retry", (c) => {
    ctx.downloader.retry();
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/cancel", (c) => {
    ctx.downloader.cancel();
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/models", async (c) => {
    const body = await parseBody(
      c,
      SetupPlan.pick({ tiers: true })
        .partial()
        .extend({
          lm: SetupPlan.shape.lm.optional(),
          modelQuality: SetupPlan.shape.modelQuality.optional(),
          lmQuality: SetupPlan.shape.lmQuality.optional(),
        }),
    );
    const settings = ctx.settings.get();
    const plan = {
      backend: settings.backend,
      tiers: body.tiers ?? [],
      lm: body.lm ?? settings.lmSize,
      modelQuality: body.modelQuality ?? settings.modelQuality,
      lmQuality: body.lmQuality ?? settings.lmQuality,
    };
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