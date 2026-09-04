import { Hono } from "hono";
import { NameBodyText, SavedStylePatch } from "@opensuno/shared";
import type { AppContext } from "../context";
import { notFound, parseBody } from "./validate";

export function styleRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.styles.list()));

  app.post("/", async (c) => {
    const body = await parseBody(c, NameBodyText);
    return c.json(ctx.styles.create(body), 201);
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.styles.get(id)) return notFound("style");
    const patch = await parseBody(c, SavedStylePatch);
    return c.json(ctx.styles.update(id, patch));
  });

  app.delete("/:id", (c) => {
    const id = c.req.param("id");
    if (!ctx.styles.get(id)) return notFound("style");
    ctx.styles.remove(id);
    return c.json({ ok: true });
  });

  return app;
}
