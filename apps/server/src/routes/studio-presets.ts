import { Hono } from "hono";
import { StudioPresetPatch, StudioPresetSave } from "@runo/shared";
import type { AppContext } from "../context";
import { requireStaff } from "../auth/scope";
import { badRequest, notFound, parseBody } from "./validate";

const maxPresets = 500;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function studioPresetRoutes(ctx: AppContext) {
  const app = new Hono();
  const { presets } = ctx.studio;

  app.get("/presets", (c) => c.json(presets.list()));

  app.post("/presets", async (c) => {
    const body = await parseBody(c, StudioPresetSave);
    const saved = presets.list();
    if (saved.length >= maxPresets && !saved.some((p) => same(p.name, body.name))) return badRequest(`You can save ${maxPresets} presets, delete one first`);
    return c.json(presets.save(body), 201);
  });

  app.patch("/presets/:id", async (c) => {
    const patch = await parseBody(c, StudioPresetPatch);
    const preset = presets.get(c.req.param("id")) ?? notFound("preset");
    const { name } = patch;
    if (name && presets.list().some((p) => p.id !== preset.id && same(p.name, name))) return badRequest("You already have a preset with that name");
    return c.json(presets.update(preset, patch));
  });

  app.delete("/presets/:id", (c) => {
    presets.remove(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/shared-presets", (c) => c.json(presets.shared()));

  app.get("/shared-presets/:id", (c) => c.json(presets.openShared(c.req.param("id")) ?? notFound("preset")));

  app.delete("/shared-presets/:id", (c) => {
    requireStaff();
    return presets.takeDown(c.req.param("id")) ? c.json({ ok: true }) : notFound("preset");
  });

  return app;
}
