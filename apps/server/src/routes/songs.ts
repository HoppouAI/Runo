import { Hono } from "hono";
import { SongPatch, SongQuery } from "@opensuno/shared";
import type { AppContext } from "../context";
import { notFound, parseBody, parseQuery } from "./validate";
import { removeSongFiles } from "../audio/files";

export function songRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.songs.list(parseQuery(c, SongQuery))));

  app.get("/:id", (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    const parent = song.parentId ? ctx.songs.get(song.parentId) : null;
    return c.json({ song, parent, children: ctx.songs.children(song.id) });
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    const patch = await parseBody(c, SongPatch);
    if (patch.liked) patch.disliked = false;
    if (patch.disliked) patch.liked = false;
    const song = ctx.songs.update(id, patch);
    if (song) ctx.events.emit({ type: "song", song });
    return c.json(song);
  });

  app.post("/:id/play", (c) => {
    ctx.songs.incrementPlay(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.delete("/:id", (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    const updated = ctx.songs.softDelete(id);
    if (updated) ctx.events.emit({ type: "song", song: updated });
    return c.json(updated);
  });

  app.post("/:id/restore", (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    const updated = ctx.songs.restore(id);
    if (updated) ctx.events.emit({ type: "song", song: updated });
    return c.json(updated);
  });

  app.delete("/:id/permanent", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    ctx.songs.hardDelete(id);
    await removeSongFiles(id);
    ctx.events.emit({ type: "songRemoved", id });
    return c.json({ ok: true });
  });

  return app;
}
