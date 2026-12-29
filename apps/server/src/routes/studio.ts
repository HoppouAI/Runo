import { createReadStream, existsSync, statSync } from "node:fs";
import { copyFile, rm } from "node:fs/promises";
import { extname } from "node:path";
import { Readable } from "node:stream";
import { Hono } from "hono";
import { z } from "zod";
import { StudioDoc, StudioExportRequest, StudioPresetSave, StudioProjectSave, StudioSplitRequest, StudioVoiceRequest, studioAssetIds } from "@runo/shared";
import type { AppContext } from "../context";
import { hasSongAudio, songSourcePath } from "../audio/files";
import { currentUserId } from "../auth/scope";
import { newId } from "../db/database";
import { assetPath, cancelStudioSplits, chooseSplit, soundsSung, startStudioSplit, studioSplitState } from "../engine/studio-split";
import { startStudioVoice } from "../engine/voice-start";
import { studioExports } from "../studio/exports";
import { soundFontRoutes } from "./soundfonts";
import { chunkUploads, moveFile } from "../uploads/chunks";
import { takeChunk } from "./chunks";
import { badRequest, notFound, parseBody } from "./validate";

const maxBytes = 500 * 1024 * 1024;
const maxSplitSeconds = 20 * 60;
const maxExportSeconds = 60 * 60;
const maxPresets = 500;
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

const NewProject = z.object({ title: z.string().trim().min(1).max(120).default("New Project"), doc: StudioDoc.optional() });
const NewAsset = z.object({ chunkId: z.string().min(1), name: z.string().trim().max(200).default(""), id: z.string().regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/).optional() });
const SongAsset = z.object({ songId: z.string().min(1) });

const baseName = (name: string) => name.replace(/\.[^.]+$/, "").trim() || "Audio";

export function studioRoutes(ctx: AppContext) {
  const app = new Hono();
  const exports = studioExports();

  app.get("/projects", (c) => c.json(ctx.studio.list()));

  app.post("/projects", async (c) => {
    const body = await parseBody(c, NewProject);
    return c.json(ctx.studio.create(body.title, body.doc ?? StudioDoc.parse({})), 201);
  });

  app.get("/projects/:id", (c) => c.json(ctx.studio.get(c.req.param("id")) ?? notFound("project")));

  app.put("/projects/:id", async (c) => {
    const patch = await parseBody(c, StudioProjectSave);
    const saved = ctx.studio.save(c.req.param("id"), patch);
    if (saved === "changed") return c.json({ error: "This project was changed somewhere else", project: ctx.studio.get(c.req.param("id")) }, 409);
    return c.json(saved ?? notFound("project"));
  });

  app.post("/projects/:id/duplicate", (c) => {
    const source = ctx.studio.get(c.req.param("id"));
    if (!source) return notFound("project");
    return c.json(ctx.studio.create(`${source.title.slice(0, 110)} copy`, source.doc), 201);
  });

  app.delete("/projects/:id", async (c) => {
    const orphans = ctx.studio.remove(c.req.param("id"));
    cancelStudioSplits(ctx, c.req.param("id"));
    await Promise.all(orphans.map((a) => rm(assetPath(a), { force: true })));
    return c.json({ ok: true });
  });

  app.get("/presets", (c) => c.json(ctx.studio.presets()));

  app.post("/presets", async (c) => {
    const body = await parseBody(c, StudioPresetSave);
    const saved = ctx.studio.presets();
    if (saved.length >= maxPresets && !saved.some((p) => p.name.toLowerCase() === body.name.toLowerCase())) return badRequest(`You can save ${maxPresets} presets, delete one first`);
    return c.json(ctx.studio.savePreset(body), 201);
  });

  app.delete("/presets/:id", (c) => {
    ctx.studio.removePreset(c.req.param("id"));
    return c.json({ ok: true });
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
    const asset = { id: newId(), ext: extname(source).toLowerCase() };
    await copyFile(source, assetPath(asset));
    return c.json(ctx.studio.addAsset({ ...asset, name: song.title, bytes: statSync(assetPath(asset)).size }), 201);
  });

  app.post("/assets/:id/separate", async (c) => {
    const body = await parseBody(c, StudioSplitRequest);
    const asset = ctx.studio.asset(c.req.param("id"));
    if (!asset || !existsSync(assetPath(asset))) return notFound("audio");
    if (body.seconds > maxSplitSeconds) return badRequest("That clip is too long to split, the limit is 20 minutes");
    const split = chooseSplit(ctx, body, { sung: soundsSung(asset.name) });
    if ("problem" in split) return badRequest(split.problem);
    return c.json(startStudioSplit(ctx, asset, split.plan, { ...body, ...split.choice }), 201);
  });

  app.post("/voice", async (c) => {
    const body = await parseBody(c, StudioVoiceRequest);
    const sources = [...new Set(body.assetIds)].map((id) => ctx.studio.asset(id) ?? notFound("audio"));
    if (sources.some((a) => !existsSync(assetPath(a)))) return notFound("audio");
    const made = startStudioVoice(ctx, sources, body);
    if ("problem" in made) return badRequest(made.problem);
    return c.json(made, 201);
  });

  app.post("/exports", async (c) => {
    const body = await parseBody(c, StudioExportRequest);
    if (!exports.works) return c.json({ error: "This server can't render audio" }, 501);
    if (exports.busy(currentUserId())) return c.json({ error: "Let your other exports finish first" }, 429);
    const total = body.parts.reduce((sum, p) => Math.max(sum, ((p.to - p.from) * 60) / body.doc.bpm), 0);
    if (total > maxExportSeconds) return badRequest("That is too long to export, the limit is an hour");
    const assets: Record<string, string> = {};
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
      headers: { "content-type": "audio/wav", "content-length": String(size), "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name.replace(/[\\/:*?"<>|]+/g, " ").trim())}`, "cache-control": "private, no-store" },
    });
  });

  app.post("/exports/:id/chunk", async (c) => {
    const file = exports.file(c.req.param("id"), currentUserId(), 0);
    const size = file ? statSync(file.path, { throwIfNoEntry: false })?.size : undefined;
    if (!file || !size) return notFound("export");
    return c.json({ chunkId: await chunkUploads().adopt(currentUserId(), file.name, file.path, size) });
  });

  app.get("/splits/:jobId",(c) => c.json(studioSplitState(ctx, c.req.param("jobId"))));

  app.get("/assets/:id/audio", (c) => {
    const asset = ctx.studio.asset(c.req.param("id"));
    const path = asset && assetPath(asset);
    const size = path ? statSync(path, { throwIfNoEntry: false })?.size : undefined;
    if (!asset || !path || size === undefined) return notFound("audio");
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, {
      headers: { "content-type": types[asset.ext] ?? "application/octet-stream", "content-length": String(size), "cache-control": "private, max-age=31536000, immutable" },
    });
  });

  return app;
}
