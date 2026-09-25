import { Hono } from "hono";
import { UserPatch } from "@opensuno/shared";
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
    const { role } = await parseBody(c, UserPatch);
    if (id === currentUserId() && role !== "staff") throw new HTTPException(400, { message: "You can't demote yourself" });
    if (id === localUserId && role !== "staff") throw new HTTPException(400, { message: "The server owner always stays staff" });
    return c.json(ctx.auth.setRole(id, role) ?? notFound("user"));
  });

  return app;
}
