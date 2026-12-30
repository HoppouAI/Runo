import { createReadStream, readFileSync, statSync } from "node:fs";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { zipSync } from "fflate";
import { stemLabel } from "@runo/shared";
import type { AppContext } from "../context";
import { coverArtSvg } from "../audio/art";
import { hasSongAudio, songMp3Path } from "../audio/files";
import { currentUserId, runAs } from "../auth/scope";
import { decodeSongWav } from "../audio/wav";
import { notFound } from "./validate";

function safeName(title: string) {
  return title.replace(/[\\/:*?"<>|]+/g, "").trim() || "song";
}

export function parseRange(header: string | undefined, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match) return null;
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) return null;
  return { start, end };
}

export function streamFile(path: string, rangeHeader: string | undefined, extra: Record<string, string>) {
  const size = statSync(path).size;
  const range = parseRange(rangeHeader, size);
  const headers: Record<string, string> = {
    "accept-ranges": "bytes",
    ...extra,
  };
  if (!range) {
    headers["content-length"] = String(size);
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { status: 200, headers });
  }
  headers["content-length"] = String(range.end - range.start + 1);
  headers["content-range"] = `bytes ${range.start}-${range.end}/${size}`;
  const stream = createReadStream(path, { start: range.start, end: range.end });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status: 206, headers });
}

function streamMp3(path: string, title: string, rangeHeader: string | undefined, download: boolean) {
  return streamFile(path, rangeHeader, {
    "content-type": "audio/mpeg",
    "cache-control": "private, max-age=31536000, immutable",
    ...(download ? { "content-disposition": `attachment; filename="${encodeURIComponent(safeName(title))}.mp3"` } : {}),
  });
}

export function mediaRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/songs/:id/stems.zip", (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    const stems = ctx.songs.children(id).filter((s) => s.kind === "stem" && s.status === "done" && hasSongAudio(s.id));
    if (stems.length === 0) return notFound("stems");
    const files: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (const stem of stems) {
      const label = stemLabel(stem.track);
      let name = `${safeName(label)}.mp3`;
      for (let n = 2; files[name]; n++) name = `${safeName(label)} ${n}.mp3`;
      files[name] = [new Uint8Array(readFileSync(songMp3Path(stem.id))), { level: 0 }];
    }
    const zip = zipSync(files);
    return new Response(new Uint8Array(zip), {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-length": String(zip.byteLength),
        "content-disposition": `attachment; filename="${encodeURIComponent(safeName(song.title))} stems.zip"`,
      },
    });
  });

  app.get("/songs/:file", async (c) => {
    const file = c.req.param("file");
    if (file.endsWith(".wav")) {
      const id = file.replace(/\.wav$/, "");
      const song = ctx.songs.get(id);
      if (!song || !hasSongAudio(id)) return notFound("audio");
      let path: string;
      try {
        path = await decodeSongWav(ctx.engine, song);
      } catch (err) {
        throw new HTTPException(503, { message: err instanceof Error ? err.message : "Could not decode this song" });
      }
      return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, {
        status: 200,
        headers: {
          "content-type": "audio/wav",
          "content-length": String(statSync(path).size),
          "content-disposition": `attachment; filename="${encodeURIComponent(safeName(song.title))}.wav"`,
        },
      });
    }
    const id = file.replace(/\.mp3$/, "");
    const song = ctx.songs.get(id);
    if (!song || !hasSongAudio(id)) return notFound("audio");
    return streamMp3(songMp3Path(id), song.title, c.req.header("range"), c.req.query("download") !== undefined);
  });

  app.get("/stream/:id/:chunk", (c) => {
    const id = c.req.param("id");
    const index = Number(c.req.param("chunk").replace(/\.flac$/, ""));
    const mine = ctx.songs.get(id) || ctx.engine.streams.owns(id, currentUserId()) || ctx.events.hears(id, currentUserId());
    const chunk = mine && Number.isInteger(index) ? (ctx.yue2.streams.chunk(id, index) ?? ctx.flash.streams.chunk(id, index) ?? ctx.engine.streams.chunk(id, index)) : null;
    if (!chunk) return notFound("stream");
    return new Response(new Uint8Array(chunk), {
      status: 200,
      headers: { "content-type": "audio/flac", "content-length": String(chunk.byteLength), "cache-control": "private, no-store" },
    });
  });

  app.get("/share/:file", (c) => {
    const share = ctx.shares.byToken(c.req.param("file").replace(/\.mp3$/, ""));
    const owner = share ? ctx.auth.user(share.userId) : null;
    if (!share || !owner || owner.role === "banned") return notFound("audio");
    return runAs(owner, () => {
      const song = ctx.songs.get(share.songId);
      if (!song || song.deletedAt || !hasSongAudio(song.id)) return notFound("audio");
      const download = c.req.query("download") !== undefined;
      if (download && !share.allowDownload) throw new HTTPException(403, { message: "The owner turned off downloads for this song" });
      return streamMp3(songMp3Path(song.id), song.title, c.req.header("range"), download);
    });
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
