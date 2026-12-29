import { Hono } from "hono";
import type { AppContext } from "../context";
import { notFound } from "./validate";
import { currentUser } from "../auth/scope";

export function jobRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => {
    const user = currentUser() ?? ctx.auth.localUser();
    return c.json({ active: ctx.jobs.active(), recent: ctx.jobs.recent(20), progress: ctx.events.progressListFor(user, ctx.progress.snapshot()), queue: ctx.events.queueFor(user, ctx.pipeline.snapshot()), streams: [...ctx.yue2.streams.listFor(user.id), ...ctx.flash.streams.listFor(user.id), ...ctx.engine.streams.listFor(user.id)] });
  });

  app.get("/:id", (c) => {
    const job = ctx.jobs.get(c.req.param("id"));
    if (!job) return notFound("job");
    return c.json(job);
  });

  app.post("/:id/cancel", (c) => {
    const id = c.req.param("id");
    const job = ctx.jobs.get(id);
    if (!job) return notFound("job");
    const cancelled = ctx.pipeline.cancel(id);
    return c.json({ ok: cancelled, job: ctx.jobs.get(id) });
  });

  app.post("/:id/songs/:songId/cancel", (c) => {
    const { id, songId } = c.req.param();
    if (!ctx.jobs.get(id)) return notFound("job");
    return c.json({ ok: ctx.pipeline.cancelSong(id, songId), job: ctx.jobs.get(id) });
  });

  return app;
}
