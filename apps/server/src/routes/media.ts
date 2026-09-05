import { createReadStream, readFileSync, statSync } from "node:fs";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { zipSync } from "fflate";
import { stemLabels, type StemTrack } from "@opensuno/shared";
import type { AppContext } from "../context";
import { coverArtSvg } from "../audio/art";
import { hasSongAudio, songAudioSize, songMp3Path } from "../audio/files";
import { decodeSongWav } from "../audio/wav";
import { notFound } from "./validate";

function safeName(title: string) {
  return title.replace(/[\\/:*?"<>|]+/g, "").trim() || "song";
}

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

  app.get("/songs/:id/stems.zip", (c) => {
    const id = c.req.param("id");
    const song = ctx.songs.get(id);
    if (!song) return notFound("song");
    const stems = ctx.songs.children(id).filter((s) => s.kind === "stem" && s.status === "done" && hasSongAudio(s.id));
    if (stems.length === 0) return notFound("stems");
    const files: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (const stem of stems) {
      const label = stemLabels[stem.track as StemTrack] ?? stem.track ?? "stem";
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
      if (!song || !song.hasLatent) return notFound("audio");
      let path: string;
      try {
        path = await decodeSongWav(ctx.engine, id);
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
    const size = songAudioSize(id);
    const range = parseRange(c.req.header("range"), size);
    const headers: Record<string, string> = {
      "content-type": "audio/mpeg",
      "accept-ranges": "bytes",
      "cache-control": "private, max-age=31536000, immutable",
    };
    if (c.req.query("download") !== undefined) {
      headers["content-disposition"] = `attachment; filename="${encodeURIComponent(safeName(song.title))}.mp3"`;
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
