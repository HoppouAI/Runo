import { createReadStream, existsSync } from "node:fs";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ArchiveRequest } from "@runo/shared";
import type { AppContext } from "../context";
import { ArchiveError, Archives } from "../audio/archive";
import { hasSongAudio, songMasterPath } from "../audio/files";
import { currentUserId } from "../auth/scope";
import { parseRange } from "./media";
import { badRequest, notFound, parseBody } from "./validate";

const maxWav = 100;

export function archiveRoutes(ctx: AppContext) {
  const app = new Hono();
  const archives = new Archives(ctx.engine);

  const mine = (id: string) => archives.find(id, currentUserId()) ?? notFound("download");

  app.post("/", async (c) => {
    const body = await parseBody(c, ArchiveRequest);
    const ids = [...new Set(body.ids)];
    if (body.format === "wav" && ids.length > maxWav) badRequest(`WAV downloads are capped at ${maxWav} songs at a time, pick fewer or use MP3`);
    const songs = ids.flatMap((id) => {
      const song = ctx.songs.get(id);
      if (!song || song.status !== "done") return [];
      return (body.format === "wav" ? song.hasLatent || existsSync(songMasterPath(song.id)) : hasSongAudio(song.id)) ? [song] : [];
    });
    if (songs.length === 0) badRequest(body.format === "wav" ? "None of those songs can be decoded to WAV" : "None of those songs have audio yet");
    try {
      return c.json(archives.start(currentUserId(), songs, body.format, ids.length - songs.length), 201);
    } catch (err) {
      if (err instanceof ArchiveError) throw new HTTPException(429, { message: err.message });
      throw err;
    }
  });

  app.get("/:id", (c) => c.json(archives.status(mine(c.req.param("id")))));

  app.delete("/:id", (c) => {
    archives.drop(mine(c.req.param("id")).id);
    return c.json({ ok: true });
  });

  app.get("/:id/file", (c) => {
    const a = mine(c.req.param("id"));
    if (a.state !== "ready") throw new HTTPException(409, { message: "That zip is not ready yet" });
    const range = parseRange(c.req.header("range"), a.size);
    const headers: Record<string, string> = {
      "content-type": "application/zip",
      "accept-ranges": "bytes",
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="songs.zip"; filename*=UTF-8''${encodeURIComponent(a.name)}`,
    };
    if (!range) {
      headers["content-length"] = String(a.size);
      return new Response(Readable.toWeb(createReadStream(a.path)) as ReadableStream, { status: 200, headers });
    }
    headers["content-length"] = String(range.end - range.start + 1);
    headers["content-range"] = `bytes ${range.start}-${range.end}/${a.size}`;
    return new Response(Readable.toWeb(createReadStream(a.path, { start: range.start, end: range.end })) as ReadableStream, { status: 206, headers });
  });

  return app;
}
