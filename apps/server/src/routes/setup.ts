import { Hono } from "hono";
import { flashLmPrecisions, RunoFilesBody, SetupPlan, stemPacks, yue2SetupModels, type DownloadItem, type ModelTier, type SetupState, type Settings } from "@runo/shared";
import type { AppContext } from "../context";
import { startPreloaded } from "../engine/preload";
import { badRequest, parseBody } from "./validate";
import { aceReady, coreModelsInstalled, installedLmSizes, installedQualities, installedTiers, listenItems, modelItems } from "../setup/manifest";
import { qualityOptions } from "../setup/availability";
import { detectHardware } from "../setup/hardware";
import { engineGb, engineItems } from "../setup/engine-release";
import { runoBytes,runoInstalled, runoModelDir, runoModelItem } from "../setup/runo-manifest";
import { itemsGb, lyricsAlignerItems, lyricsAlignerPath, yue2Items, yue2Ready } from "../setup/yue2-manifest";
import { flashItems, flashReady } from "../setup/flash-manifest";
import { removerItems, stemItems, stemSettingsFor } from "../setup/stem-manifest";
import { pythonGb,pythonItems, pythonReady } from "../setup/python-env";
import { currentUserId } from "../auth/scope";

export function setupRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/state", async (c) => {
    const state: SetupState = {
      engineInstalled: runoInstalled(),
      ready: { ace: aceReady(), yue2: yue2Ready(), flash: flashReady() },
      coreModelsInstalled: coreModelsInstalled(),
      installedTiers: installedTiers(),
      installedLm: installedLmSizes(),
      lyricsAligner: lyricsAlignerPath() !== null,
      downloads: ctx.downloader.items(),
      downloading: ctx.downloader.active(),
      qualityOptions: qualityOptions(),
      installedQualities: installedQualities(),
      packGb: {
        engine: (await engineGb(ctx.settings.server().backend)) + (pythonReady() ? 0 : pythonGb),
        yue2: Object.fromEntries(yue2SetupModels.map((m) => [m, itemsGb(yue2Items(m))])) as SetupState["packGb"]["yue2"],
        flash: Object.fromEntries(flashLmPrecisions.map((b) => [b, itemsGb([...flashItems(b), ...listenItems(), ...lyricsAlignerItems()])])) as SetupState["packGb"]["flash"],
        stems: Object.fromEntries(stemPacks.map((p) => [p, itemsGb(stemItems([p]))])) as SetupState["packGb"]["stems"],
        stemsShared: itemsGb(removerItems()),
      },
    };
    return c.json(state);
  });

  app.get("/hardware", async (c) => c.json(await detectHardware()));

  app.post("/plan", async (c) => {
    const plan = await parseBody(c, SetupPlan);
    const items: DownloadItem[] = await engineItems(plan.backend);
    if (plan.engines.includes("ace")) items.push(...modelItems(plan.tiers.length ? plan.tiers : ["fast"], plan.lm, plan.modelQuality, plan.lmQuality), ...lyricsAlignerItems());
    const yue2Render = plan.engines.includes("flash") && plan.flashYue2Render === true;
    const wantsYue2 = plan.engines.includes("yue2") || yue2Render;
    if (wantsYue2) items.push(...yue2Items(plan.yue2Model));
    if (plan.engines.includes("flash")) items.push(...flashItems(plan.flashBits));
    if (plan.engines.includes("flash") && !plan.engines.includes("ace")) items.push(...listenItems(), ...lyricsAlignerItems());
    items.push(...stemItems(plan.stems), ...pythonItems());
    const stems = stemSettingsFor(ctx.settings.server().stems, plan.stems);
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(dedupe(items));
    ctx.settings.resetPrefs(currentUserId(), ["modelTier"]);
    const current = ctx.settings.server();
    const patch: Partial<Settings> = { backend: plan.backend, modelTier: primaryTier(plan), stems };
    if (plan.engines.includes("ace")) Object.assign(patch, { lmSize: plan.lm, modelQuality: plan.modelQuality, lmQuality: plan.lmQuality });
    if (wantsYue2) patch.yue2 = { ...current.yue2, backbone: plan.yue2Model === "ftw" ? "ftw" : "stock" };
    if (plan.engines.includes("flash")) patch.flash = { ...current.flash, bits: plan.flashBits, ...(plan.flashYue2Render === undefined ? {} : { yue2Render: plan.flashYue2Render }) };
    if (plan.preload) patch.preload = [...new Set(plan.preload)];
    ctx.settings.updateServer(patch);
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
    const wanted = modelItems(body.tiers ?? [], body.lm ?? settings.lmSize, body.modelQuality ?? settings.modelQuality, body.lmQuality ?? settings.lmQuality);
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(wanted);
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/files", async (c) => {
    const body = await parseBody(c, RunoFilesBody);
    const items = body.files.map((f) => {
      const dir = runoModelDir(f.path);
      if (!dir || !runoBytes(f.path)) badRequest(`${f.label} is not a file Runo can download`);
      return runoModelItem(f.path, f.label, dir);
    });
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(items);
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/lyrics-aligner", (c) => {
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(lyricsAlignerItems());
    return c.json({ items: ctx.downloader.items() });
  });

  app.post("/finish", async (c) => {
    for (const sup of [ctx.engine, ctx.yue2, ctx.flash]) sup.refreshInstallState();
    if (ctx.settings.get().autoStartEngine && aceReady()) void ctx.engine.start();
    const ready = { ace: aceReady(), yue2: yue2Ready(), flash: flashReady() };
    startPreloaded(ctx, ctx.settings.server().preload.filter((e) => ready[e]));
    return c.json({ ready, engineInstalled: runoInstalled() });
  });

  return app;
}

function dedupe(items: DownloadItem[]) {
  const seen = new Set<string>();
  return items.filter((it) => !seen.has(it.id) && seen.add(it.id));
}

function primaryTier(plan: SetupPlan): ModelTier {
  if (plan.primary === "yue2") return "yue2";
  if (plan.primary === "flash") return "flash";
  const order: ModelTier[] = ["hoppouai-v2", "hoppouai", "hoppouai-fast", "fast", "xl-fast", "xl-blend", "quality", "xl-quality", "turbo-studio", "studio", "xl-studio"];
  return order.find((t) => plan.tiers.includes(t)) ?? "fast";
}
