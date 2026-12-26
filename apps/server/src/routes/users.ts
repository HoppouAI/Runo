import { Hono } from "hono";
import { UserPatch } from "@runo/shared";
import type { AppContext } from "../context";
import { HTTPException } from "hono/http-exception";
import { currentUserId, localUserId, requireStaff } from "../auth/scope";
import { notFound, parseBody } from "./validate";
import { StatsRepo } from "../db/repos/stats";

export function userRoutes(ctx: AppContext) {
  const app = new Hono();
  const stats = new StatsRepo(ctx.db);

  app.use("*", async (_c, next) => {
    requireStaff();
    await next();
  });

  app.get("/", (c) => c.json(ctx.auth.users.list()));

  app.get("/stats", async (c) => c.json(await stats.all(ctx.auth.users.list())));

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    const { role, promoted } = await parseBody(c, UserPatch);
    const demoted = role !== undefined && role !== "staff";
    if (id === currentUserId() && demoted) throw new HTTPException(400, { message: "You can't demote yourself" });
    if (id === localUserId && demoted) throw new HTTPException(400, { message: "The server owner always stays staff" });
    if (promoted !== undefined) ctx.auth.setPromoted(id, promoted);
    if (role !== undefined) ctx.auth.setRole(id, role);
    return c.json(ctx.auth.user(id) ?? notFound("user"));
  });

  return app;
}
