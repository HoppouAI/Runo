import { Hono } from "hono";
import { NewNote, noteLimits, NoteSave } from "@runo/shared";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody } from "./validate";

export function noteRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.notes.list()));

  app.post("/", async (c) => {
    const body = await parseBody(c, NewNote);
    if (ctx.notes.count() >= noteLimits.notes) return badRequest("Your notebook is full, delete a few old notes first");
    return c.json(ctx.notes.create(body), 201);
  });

  app.put("/:id", async (c) => {
    const patch = await parseBody(c, NoteSave);
    return c.json(ctx.notes.save(c.req.param("id"), patch) ?? notFound("note"));
  });

  app.delete("/:id", (c) => {
    ctx.notes.remove(c.req.param("id"));
    return c.json({ ok: true });
  });

  return app;
}
