import { Hono } from "hono";
import { z } from "zod";
import { NameBody } from "@opensuno/shared";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody } from "./validate";

const WorkspacePatch = z.object({ name: z.string().min(1).max(120).optional(), archived: z.boolean().optional() });

export function workspaceRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.workspaces.list()));

  app.post("/", async (c) => {
    const { name } = await parseBody(c, NameBody);
    return c.json(ctx.workspaces.create(name), 201);
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.workspaces.get(id)) return notFound("workspace");
    const patch = await parseBody(c, WorkspacePatch);
    if (patch.name !== undefined) ctx.workspaces.rename(id, patch.name);
    if (patch.archived !== undefined) ctx.workspaces.setArchived(id, patch.archived);
    return c.json(ctx.workspaces.get(id));
  });

  app.delete("/:id", (c) => {
    const id = c.req.param("id");
    if (!ctx.workspaces.get(id)) return notFound("workspace");
    if (!ctx.workspaces.remove(id)) return badRequest("The default workspace cannot be deleted");
    return c.json({ ok: true });
  });

  return app;
}
