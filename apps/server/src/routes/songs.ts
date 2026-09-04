import { Hono } from "hono";
import { BulkSongBody, SongPatch, SongQuery } from "@opensuno/shared";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody, parseQuery } from "./validate";
import { hasSongAudio, removeSongFiles } from "../audio/files";
import { songPeaks } from "../audio/peaks";

export function songRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.songs.list(parseQuery(c, SongQuery))));

  app.post("/bulk", async (c) => {
    const body = await parseBody(c, BulkSongBody);
    if (body.action === "move" && !body.workspaceId) badRequest("workspaceId is required to move songs");
    const ids = body.ids.filter((id) => ctx.songs.get(id));
    for (const id of ids) {
      if (body.action === "delete") {
        ctx.songs.hardDelete(id);
        await removeSongFiles(id);
        ctx.events.emit({ type: "songRemoved", id });
        continue;
      }
      const song =
        body.action === "trash" ? ctx.songs.softDelete(id)
        : body.action === "restore" ? ctx.songs.restore(id)
        : body.action === "like" ? ctx.songs.update(id, { liked: true, disliked: false })
        : body.action === "unlike" ? ctx.songs.update(id, { liked: false })
        : ctx.songs.update(id, { workspaceId: body.workspaceId });
      if (song) ctx.events.emit({ type: "song", song });
    }
    return c.json({ ok: true, count: ids.length });
  });

  app.get("/:id", (c) => {
    const song = ctx.songs.get(c.req.param("id"));
    if (!song) return notFound("song");
    const parent = song.parentId ? ctx.songs.get(song.parentId) : null;
    return c.json({ song, parent, children: ctx.songs.children(song.id) });
  });

  app.get("/:id/peaks", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id) || !hasSongAudio(id)) return notFound("audio");
    c.header("cache-control", "private, max-age=31536000, immutable");
    return c.json(await songPeaks(id));
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.songs.get(id)) return notFound("song");
    const patch = await parseBody(c, SongPatch);
    if (patch.liked) patch.disliked = false;
    if (patch.disliked) patch.liked = false;
    if (patch.lyrics !== undefined && patch.instrumental === undefined) patch.instrumental = /^\s*\[instrumental\]\s*$/i.test(patch.lyrics);
    if (patch.vocalLanguage !== undefined) patch.vocalLanguage = patch.vocalLanguage.trim().toLowerCase();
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
