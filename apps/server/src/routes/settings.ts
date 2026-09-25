import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { maskedSecret, secretSettingKeys, SettingsPatch, type Settings } from "@opensuno/shared";
import type { AppContext } from "../context";
import { isStaff } from "../auth/scope";
import { parseBody } from "./validate";

function view(settings: Settings): Settings {
  if (isStaff()) return settings;
  const out: Record<string, unknown> = { ...settings };
  for (const k of secretSettingKeys) out[k] = settings[k].trim() ? maskedSecret : "";
  return out as Settings;
}

export function settingsRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(view(ctx.settings.get())));

  app.put("/", async (c) => {
    const patch = await parseBody(c, SettingsPatch);
    const staff = isStaff();
    if (patch.loginRequired && !ctx.settings.server().loginRequired && !ctx.auth.localUser().discordLinked) throw new HTTPException(400, { message: "Link your Discord first so you keep staff once sign in is on" });
    if (!staff && ctx.settings.changesServer(patch)) throw new HTTPException(403, { message: "Only staff can change server settings" });
    const before = ctx.settings.server();
    ctx.settings.update(patch, staff);
    const after = ctx.settings.server();
    const engineChanged = before.backend !== after.backend || before.modelMemory !== after.modelMemory || before.decodeTile !== after.decodeTile;
    if (engineChanged && ctx.engine.isReady()) void ctx.engine.restart();
    const yue2Changed = engineChanged || before.yue2.kvQ8 !== after.yue2.kvQ8;
    if (yue2Changed && ctx.yue2.isReady()) void ctx.yue2.restart();
    return c.json(view(ctx.settings.get()));
  });

  return app;
}
