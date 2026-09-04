import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { Hono } from "hono";
import type { AppContext } from "../context";
import { coverArtSvg } from "../audio/art";
import { hasSongAudio, songAudioSize, songMp3Path } from "../audio/files";
import { notFound } from "./validate";

function parseRange(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match) return null;
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) return null;
  return { start, end };
}

export function mediaRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/songs/:file", (c) => {
    const id = c.req.param("file").replace(/\.mp3$/, "");
    const song = ctx.songs.get(id);
    if (!song || !hasSongAudio(id)) return notFound("audio");
    const size = songAudioSize(id);
    const range = parseRange(c.req.header("range"), size);
    const headers: Record<string, string> = {
      "content-type": "audio/mpeg",
      "accept-ranges": "bytes",
      "cache-control": "private, max-age=31536000, immutable",
    };
    if (c.req.query("download") !== undefined) {
      const safe = song.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "song";
      headers["content-disposition"] = `attachment; filename="${encodeURIComponent(safe)}.mp3"`;
    }
    if (!range) {
      headers["content-length"] = String(size);
      return new Response(Readable.toWeb(createReadStream(songMp3Path(id))) as ReadableStream, { status: 200, headers });
    }
    headers["content-length"] = String(range.end - range.start + 1);
    headers["content-range"] = `bytes ${range.start}-${range.end}/${size}`;
    const stream = createReadStream(songMp3Path(id), { start: range.start, end: range.end });
    return new Response(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
  });

  app.get("/art/:file", (c) => {
    const seed = c.req.param("file").replace(/\.svg$/, "");
    return c.body(coverArtSvg(seed), 200, {
      "content-type": "image/svg+xml",
      "cache-control": "public, max-age=31536000, immutable",
    });
  });

  return app;
}
