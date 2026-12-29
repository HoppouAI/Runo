import { Hono } from "hono";
import { sameValue, StudioPresetPatch, StudioPresetSave } from "@runo/shared";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody } from "./validate";

const maxPresets = 500;
const full = `You can save ${maxPresets} presets, delete one first`;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function studioPresetRoutes(ctx: AppContext) {
  const app = new Hono();
  const { presets } = ctx.studio;

  app.get("/presets", (c) => c.json(presets.list()));

  app.post("/presets", async (c) => {
    const body = await parseBody(c, StudioPresetSave);
    const saved = presets.list();
    if (saved.length >= maxPresets && !saved.some((p) => same(p.name, body.name))) return badRequest(full);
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

  app.post("/presets/:id/link", (c) => c.json(presets.makeLink(c.req.param("id")) ?? notFound("preset")));

  app.delete("/presets/:id/link", (c) => {
    presets.closeLink(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/preset-links/:token", (c) => c.json((presets.byLink(c.req.param("token")) ?? notFound("preset")).about));

  app.post("/preset-links/:token", (c) => {
    const { preset, about } = presets.byLink(c.req.param("token")) ?? notFound("preset");
    const mine = presets.list();
    const have = about.mine ? preset : mine.find((p) => p.name.toLowerCase().startsWith(preset.name.slice(0, 75).toLowerCase()) && sameValue(p.effects, preset.effects));
    if (have) return c.json(have);
    if (mine.length >= maxPresets) return badRequest(full);
    let name = preset.name;
    for (let n = 2; mine.some((p) => same(p.name, name)); n++) name = `${preset.name.slice(0, 75)} ${n}`;
    return c.json(presets.save({ name, blurb: preset.blurb, group: preset.group, effects: preset.effects }), 201);
  });

  return app;
}
