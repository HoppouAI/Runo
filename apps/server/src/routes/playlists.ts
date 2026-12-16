import { Hono } from "hono";
import { z } from "zod";
import { IdList, toSongSummary } from "@runo/shared";
import type { AppContext } from "../context";
import { notFound, parseBody, parseQuery } from "./validate";

const PlaylistBody = z.object({ name: z.string().min(1).max(120), description: z.string().max(500).default("") });
const PlaylistPatch = PlaylistBody.partial();
const ContainingQuery = z.object({ ids: z.preprocess((v) => (typeof v === "string" ? v.split(",").filter(Boolean) : v), z.array(z.string()).max(500)) });

export function playlistRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.playlists.list()));

  app.get("/containing", (c) => {
    const { ids } = parseQuery(c, ContainingQuery);
    return c.json(ctx.playlists.containing(ids));
  });

  app.post("/", async (c) => {
    const body = await parseBody(c, PlaylistBody);
    return c.json(ctx.playlists.create(body.name, body.description), 201);
  });

  app.get("/:id", (c) => {
    const playlist = ctx.playlists.get(c.req.param("id"));
    if (!playlist) return notFound("playlist");
    const ids = ctx.playlists.songIds(playlist.id);
    const songs = ids.flatMap((id) => {
      const song = ctx.songs.get(id);
      return song && !song.deletedAt ? [toSongSummary(song)] : [];
    });
    return c.json({ playlist, songs });
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.playlists.get(id)) return notFound("playlist");
    const patch = await parseBody(c, PlaylistPatch);
    return c.json(ctx.playlists.update(id, patch));
  });

  app.delete("/:id", (c) => {
    const id = c.req.param("id");
    if (!ctx.playlists.get(id)) return notFound("playlist");
    ctx.playlists.remove(id);
    return c.json({ ok: true });
  });

  app.post("/:id/songs", async (c) => {
    const id = c.req.param("id");
    if (!ctx.playlists.get(id)) return notFound("playlist");
    const { ids } = await parseBody(c, IdList);
    return c.json(ctx.playlists.addSongs(id, ids.filter((s) => ctx.songs.get(s))));
  });

  app.delete("/:id/songs/:songId", (c) => {
    const id = c.req.param("id");
    if (!ctx.playlists.get(id)) return notFound("playlist");
    return c.json(ctx.playlists.removeSong(id, c.req.param("songId")));
  });

  app.put("/:id/order", async (c) => {
    const id = c.req.param("id");
    if (!ctx.playlists.get(id)) return notFound("playlist");
    const { ids } = await parseBody(c, IdList);
    return c.json(ctx.playlists.reorder(id, ids));
  });

  return app;
}
