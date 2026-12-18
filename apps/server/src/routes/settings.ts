import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { maskedSecret, secretSettingKeys, SettingsPatch, type Settings } from "@runo/shared";
import type { AppContext } from "../context";
import { isStaff } from "../auth/scope";
import { startPreloaded } from "../engine/preload";
import { cleanEngineUrl } from "../engine/remote";
import { clearSiteIcon, saveSiteIcon, siteIconMaxBytes } from "../site-icon";
import { parseBody } from "./validate";

function view(settings: Settings): Settings {
  if (isStaff()) return settings;
  const out: Record<string, unknown> = { ...settings };
  for (const k of secretSettingKeys) out[k] = settings[k].trim() ? maskedSecret : "";
  out.servers = [];
  return out as Settings;
}

async function restartEverything(ctx: AppContext) {
  const running = [ctx.engine, ctx.yue2, ctx.flash].filter((e) => e.isRunning());
  await ctx.runo.restartAll();
  for (const e of running) void e.start();
}

export function settingsRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(view(ctx.settings.get())));

  app.put("/", async (c) => {
    const patch = await parseBody(c, SettingsPatch);
    const staff = isStaff();
    if (patch.loginRequired && !ctx.settings.server().loginRequired && !ctx.auth.localUser().discordLinked) throw new HTTPException(400, { message: "Link your Discord first so you keep staff once sign in is on" });
    if (!staff && ctx.settings.changesServer(patch)) throw new HTTPException(403, { message: "Only staff can change server settings" });
    if (patch.servers) {
      if (patch.servers.some((s) => s.url.trim() && !cleanEngineUrl(s.url))) throw new HTTPException(400, { message: "A server address has to start with http:// or https://" });
      if (new Set(patch.servers.map((s) => s.id)).size !== patch.servers.length) throw new HTTPException(400, { message: "Two servers share an id, reload the page and try again" });
      patch.servers = patch.servers.map((s) => ({ ...s, url: cleanEngineUrl(s.url), key: s.key.trim(), name: s.name.trim() }));
    }
    const before = ctx.settings.server();
    ctx.settings.update(patch, staff);
    const after = ctx.settings.server();
    const engineChanged = before.modelMemory !== after.modelMemory || before.decodeTile !== after.decodeTile || before.idleUnload !== after.idleUnload || before.mainGpu !== after.mainGpu || before.helperGpu !== after.helperGpu;
    const added = after.preload.filter((e) => !before.preload.includes(e));
    if (JSON.stringify(before.servers) !== JSON.stringify(after.servers) || before.localSongs !== after.localSongs) void ctx.engine.servers.check().then(() => ctx.pipeline.serversChanged());
    if (before.maintenance !== after.maintenance || before.maintenanceMessage !== after.maintenanceMessage) ctx.events.emit({ type: "maintenance", on: after.maintenance, message: after.maintenanceMessage });
    const f0 = before.flash;
    const f1 = after.flash;
    if (before.backend !== after.backend) void restartEverything(ctx);
    else {
      if (engineChanged && ctx.engine.isReady()) void ctx.engine.restart();
      if ((engineChanged || before.yue2.kvQ8 !== after.yue2.kvQ8) && ctx.yue2.isReady()) void ctx.yue2.restart();
      if ((engineChanged || f0.bits !== f1.bits || f0.model !== f1.model || f0.loops !== f1.loops || f0.drafter !== f1.drafter) && ctx.flash.isReady()) void ctx.flash.restart();
      if (added.length) startPreloaded(ctx, added, !engineChanged);
    }
    return c.json(view(ctx.settings.get()));
  });

  app.put("/site-icon", async (c) => {
    if (!isStaff()) throw new HTTPException(403, { message: "Only staff can change the site icon" });
    if (Number(c.req.header("content-length") ?? 0) > siteIconMaxBytes) throw new HTTPException(413, { message: "The icon has to be under 1 MB" });
    try {
      saveSiteIcon(ctx.settings, Buffer.from(await c.req.arrayBuffer()));
    } catch (err) {
      throw new HTTPException(400, { message: err instanceof Error ? err.message : "Could not save the icon" });
    }
    return c.json(view(ctx.settings.get()));
  });

  app.delete("/site-icon", (c) => {
    if (!isStaff()) throw new HTTPException(403, { message: "Only staff can change the site icon" });
    clearSiteIcon(ctx.settings);
    return c.json(view(ctx.settings.get()));
  });

  return app;
}
