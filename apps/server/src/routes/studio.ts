import { createReadStream, existsSync, statSync } from "node:fs";
import { copyFile, readFile, rm } from "node:fs/promises";
import { extname } from "node:path";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { StudioConvertRequest, StudioDoc, StudioDryRequest, StudioExportRequest, StudioProjectSave, StudioSplitRequest, StudioVoiceRequest, studioAssetIds, studioRefusals, type StudioRight, type StudioSongAsset } from "@runo/shared";
import type { AppContext } from "../context";
import { toShareFile } from "../audio/ffmpeg";
import { hasSongAudio, songSourcePath } from "../audio/files";
import { exactSeconds } from "../audio/length";
import { currentUserId } from "../auth/scope";
import { newId } from "../db/database";
import { assetPath, chooseSplit, soundsSung, startStudioSplit, studioSplitState } from "../engine/studio-split";
import { startStudioDry, startStudioVoice } from "../engine/voice-start";
import { studioExports } from "../studio/exports";
import { copyProject, throwAway } from "../studio/keep";
import { museAssets } from "../studio/muse-font";
import { studioSongState } from "../studio/songs";
import { streamFile } from "./media";
import { soundFontRoutes } from "./soundfonts";
import { studioFileRoutes } from "./studio-files";
import { studioLinkRoutes } from "./studio-links";
import { studioLyricsRoutes } from "./studio-lyrics";
import { studioMatchRoutes } from "./studio-match";
import { studioMidiRoutes } from "./studio-midi";
import { studioPresetRoutes } from "./studio-presets";
import { studioLibraryRoutes } from "./studio-library";
import { studioPluginRoutes } from "./studio-plugins";
import { chunkUploads, moveFile } from "../uploads/chunks";
import { takeChunk } from "./chunks";
import { badRequest, notFound, parseBody } from "./validate";

const maxBytes = 500 * 1024 * 1024;
const maxSplitSeconds = 20 * 60;
const maxExportSeconds = 60 * 60;
const types: Record<string, string> = {
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".webm": "audio/webm",
};

const NewProject = z.object({ title: z.string().trim().min(1).max(120).default("New Project"), doc: StudioDoc.optional(), folderId: z.string().max(64).default("") });
const NewAsset = z.object({ chunkId: z.string().min(1), name: z.string().trim().max(200).default(""), id: z.string().regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/).optional() });
const SongAsset = z.object({ songId: z.string().min(1) });

const baseName = (name: string) => name.replace(/\.[^.]+$/, "").trim() || "Audio";

export function studioRoutes(ctx: AppContext) {
  const app = new Hono();
  const exports = studioExports();

  const refuse = (assetIds: Iterable<string>, right: StudioRight) => {
    for (const id of assetIds) if (ctx.studio.asset(id) && !ctx.studio.mayUse(id, right)) throw new HTTPException(403, { message: studioRefusals[right] });
  };

  app.route("/plugins", studioPluginRoutes());
  app.route("/", studioLibraryRoutes(ctx));
  app.route("/", studioFileRoutes(ctx));
  app.route("/", studioPresetRoutes(ctx));

  app.get("/projects", (c) => c.json(ctx.studio.list()));

  app.post("/projects", async (c) => {
    const body = await parseBody(c, NewProject);
    return c.json(ctx.studio.create(body.title, body.doc ?? StudioDoc.parse({}), ctx.studio.folders.get(body.folderId) ? body.folderId : ""), 201);
  });

  app.get("/projects/:id", (c) => c.json(ctx.studio.get(c.req.param("id")) ?? notFound("project")));

  app.put("/projects/:id", async (c) => {
    const patch = await parseBody(c, StudioProjectSave);
    const id = c.req.param("id");
    const saved = ctx.studio.save(id, patch);
    if (saved === "changed") return c.json({ error: "This project was changed somewhere else", project: ctx.studio.get(id) }, 409);
    if (saved) ctx.events.emit({ type: "studio", projectId: id, rev: saved.rev, label: "", gone: false }, ctx.studio.people.everyone(id));
    return c.json(saved ?? notFound("project"));
  });

  app.post("/projects/:id/duplicate", async (c) => {
    const source = ctx.studio.get(c.req.param("id"));
    if (!source) return notFound("project");
    ctx.studio.need(source.id, "copy");
    return c.json(await copyProject(ctx, source), 201);
  });

  app.delete("/projects/:id", (c) => {
    if (throwAway(ctx, c.req.param("id"))) return c.json({ ok: true });
    return ctx.studio.can(c.req.param("id")) ? badRequest("Only the owner of this project can delete it") : notFound("project");
  });

  app.post("/assets", async (c) => {
    const body = await parseBody(c, NewAsset);
    const chunk = takeChunk(body.chunkId);
    const ext = extname(chunk.name).toLowerCase();
    if (!types[ext] || chunk.size > maxBytes) {
      await rm(chunk.path, { force: true });
      return badRequest(types[ext] ? "That file is over 500 MB" : "That file type is not supported, try wav, mp3, flac, ogg or m4a");
    }
    if (body.id && ctx.studio.assetTaken(body.id)) {
      await rm(chunk.path, { force: true });
      return badRequest("That recording is already saved");
    }
    const id = body.id ?? newId();
    await moveFile(chunk.path, assetPath({ id, ext }));
    return c.json(ctx.studio.addAsset({ id, ext, name: baseName(body.name || chunk.name), bytes: chunk.size }), 201);
  });

  app.route("/soundfonts", soundFontRoutes(ctx));

  app.post("/assets/from-song", async (c) => {
    const { songId } = await parseBody(c, SongAsset);
    const song = ctx.songs.get(songId);
    if (!song || !hasSongAudio(songId)) return notFound("song");
    const source = songSourcePath(songId);
    const { size, mtime } = statSync(source);
    const kept = ctx.studio.songCopy(songId, size, mtime.toISOString());
    const seconds = await exactSeconds(source);
    if (kept && existsSync(assetPath(kept))) return c.json({ id: kept.id, name: kept.name, bytes: kept.bytes, createdAt: kept.createdAt, seconds } satisfies StudioSongAsset);
    const asset = { id: newId(), ext: extname(source).toLowerCase() };
    await copyFile(source, assetPath(asset));
    return c.json({ ...ctx.studio.addAsset({ ...asset, name: song.title, bytes: statSync(assetPath(asset)).size, songId }), seconds } satisfies StudioSongAsset, 201);
  });

  app.get("/assets/:id/song", (c) => {
    const songId = ctx.studio.assetSong(c.req.param("id"));
    const song = songId ? ctx.songs.get(songId) : null;
    return c.json({ songId: song && !song.deletedAt && song.status === "done" && hasSongAudio(song.id) ? song.id : null });
  });

  app.post("/assets/:id/separate", async (c) => {
    const body = await parseBody(c, StudioSplitRequest);
    const asset = ctx.studio.asset(c.req.param("id"));
    if (!asset || !existsSync(assetPath(asset))) return notFound("audio");
    refuse([asset.id], "edit");
    if (body.seconds > maxSplitSeconds) return badRequest("That clip is too long to split, the limit is 20 minutes");
    const split = chooseSplit(ctx, body, { sung: soundsSung(asset.name) });
    if ("problem" in split) return badRequest(split.problem);
    return c.json(startStudioSplit(ctx, asset, split.plan, { ...body, ...split.choice }), 201);
  });

  const recordings = (assetIds: string[]) => {
    const sources = [...new Set(assetIds)].map((id) => ctx.studio.asset(id) ?? notFound("audio"));
    refuse(assetIds, "edit");
    return sources.some((a) => !existsSync(assetPath(a))) ? notFound("audio") : sources;
  };

  app.post("/voice", async (c) => {
    const body = await parseBody(c, StudioVoiceRequest);
    const made = startStudioVoice(ctx, recordings(body.assetIds), body);
    return "problem" in made ? badRequest(made.problem) : c.json(made, 201);
  });

  app.post("/dereverb", async (c) => {
    const body = await parseBody(c, StudioDryRequest);
    const made = startStudioDry(ctx, recordings(body.assetIds), body);
    return "problem" in made ? badRequest(made.problem) : c.json(made, 201);
  });

  app.route("/lyrics", studioLyricsRoutes(ctx, recordings));
  app.route("/match", studioMatchRoutes(recordings));
  app.route("/midi", studioMidiRoutes(recordings));
  app.route("/links", studioLinkRoutes(ctx));

  app.post("/exports", async (c) => {
    const body = await parseBody(c, StudioExportRequest);
    if (body.projectId) ctx.studio.need(body.projectId, "export");
    refuse(studioAssetIds(body.doc), "export");
    if (!exports.works) return c.json({ error: "This server can't render audio" }, 501);
    if (exports.busy(currentUserId())) return c.json({ error: "Let your other exports finish first" }, 429);
    const total = body.parts.reduce((sum, p) => Math.max(sum, ((p.to - p.from) * 60) / body.doc.bpm), 0);
    if (total > maxExportSeconds) return badRequest("That is too long to export, the limit is an hour");
    const assets = await museAssets(body.doc);
    for (const id of studioAssetIds(body.doc)) {
      const asset = ctx.studio.asset(id);
      if (asset && existsSync(assetPath(asset))) assets[id] = assetPath(asset);
    }
    return c.json(exports.start(currentUserId(), body, assets), 201);
  });

  app.get("/exports/:id", (c) => c.json(exports.state(c.req.param("id"), currentUserId()) ?? notFound("export")));

  app.delete("/exports/:id", (c) => {
    exports.drop(c.req.param("id"), currentUserId());
    return c.json({ ok: true });
  });

  app.get("/exports/:id/files/:index", (c) => {
    const file = exports.file(c.req.param("id"), currentUserId(), Number(c.req.param("index")));
    const size = file ? statSync(file.path, { throwIfNoEntry: false })?.size : undefined;
    if (!file || size === undefined) return notFound("export");
    return new Response(Readable.toWeb(createReadStream(file.path)) as ReadableStream, {
      headers: { "content-type": types[extname(file.path)] ?? "audio/wav", "content-length": String(size), "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name.replace(/[\\/:*?"<>|]+/g, " ").trim())}`, "cache-control": "private, no-store" },
    });
  });

  app.post("/convert", async (c) => {
    const { chunkId, format } = await parseBody(c, StudioConvertRequest);
    const chunk = takeChunk(chunkId);
    const made = `${chunk.path}.${format}`;
    try {
      if (format === "wav" || extname(chunk.name).toLowerCase() !== ".wav") return badRequest("Only a WAV can be turned into MP3 or M4A");
      await toShareFile(chunk.path, made, format, baseName(chunk.name));
      return new Response(await readFile(made), { headers: { "content-type": types[`.${format}`] ?? "application/octet-stream", "cache-control": "private, no-store" } });
    } finally {
      await Promise.all([chunk.path, made].map((path) => rm(path, { force: true })));
    }
  });

  app.post("/exports/:id/chunk", async (c) => {
    const file = exports.file(c.req.param("id"), currentUserId(), 0);
    const size = file ? statSync(file.path, { throwIfNoEntry: false })?.size : undefined;
    if (!file || !size) return notFound("export");
    return c.json({ chunkId: await chunkUploads().adopt(currentUserId(), file.name, file.path, size) });
  });

  app.get("/splits/:jobId", (c) => c.json(studioSplitState(ctx, c.req.param("jobId"))));

  app.get("/songs/:id", async (c) => c.json((await studioSongState(ctx, c.req.param("id"))) ?? notFound("song")));

  app.get("/assets/:id/audio", (c) => {
    const asset = ctx.studio.asset(c.req.param("id"));
    const path = asset && assetPath(asset);
    if (!asset || !path || !existsSync(path)) return notFound("audio");
    return streamFile(path, c.req.header("range"), { "content-type": types[asset.ext] ?? "application/octet-stream", etag: `"${asset.id}"`, "cache-control": "private, max-age=31536000, immutable" });
  });

  return app;
}
