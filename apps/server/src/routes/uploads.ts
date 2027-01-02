import { extname, resolve } from "node:path";
import { rm, writeFile } from "node:fs/promises";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppContext } from "../context";
import { userDir } from "../auth/folders";
import { newId } from "../db/database";
import { z } from "zod";
import { NoteGrid } from "@runo/shared";
import { toMp3, toWav48k, wavDuration, writeFlac } from "../audio/ffmpeg";
import { songMasterPath, songMp3Path } from "../audio/files";
import { saveNoteGrid } from "../engine/yue2/abc";
import { badRequest, parseBody } from "./validate";
import { takeChunk } from "./chunks";
import { moveFile } from "../uploads/chunks";
import { importSong } from "./import-song";
import { checkQueueLimit } from "../auth/limits";

const maxBytes = 200 * 1024 * 1024;
const unsupported = "That file type is not supported, try mp3, wav, flac, ogg or m4a";
const ChunkedUpload = z.object({ chunkId: z.string().min(1), title: z.string().max(200).optional(), workspaceId: z.string().default("default"), skipAnalysis: z.boolean().default(false), normalize: z.boolean().default(false), hidden: z.boolean().default(false) });
const NotesUpload = z.object({ chunkId: z.string().min(1), title: z.string().trim().min(1).max(120), grid: NoteGrid.nullable() });

function extensionFor(name: string, type: string) {
  return extname(name).toLowerCase() || (type.includes("webm") ? ".webm" : type.includes("ogg") ? ".ogg" : ".bin");
}

function titleFor(requested: string, fileName: string) {
  return (requested.trim() || fileName.replace(/\.[^.]+$/, "").trim() || "Upload").slice(0, 120);
}

const allowed = new Set([".mp3", ".wav", ".flac", ".ogg", ".oga", ".opus", ".m4a", ".aac", ".webm", ".mp4", ".aiff", ".aif", ".wma"]);

export function uploadRoutes(ctx: AppContext) {
  const app = new Hono();

  const start = (sourcePath: string, id: string, title: string, workspaceId: string, skipAnalysis: boolean, normalize: boolean, hidden = false) => {
    const song = importSong(id, title, ctx.workspaces.get(workspaceId) ? workspaceId : "default", hidden);
    const job = ctx.jobs.insert(newId(), `Import ${title}`, { uploadId: id });
    ctx.songs.insert(song, job.id);
    ctx.events.emit({ type: "song", song });
    const fullJob = ctx.jobs.get(job.id) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    ctx.ingest.enqueue({ job: fullJob, songId: id, sourcePath, skipAnalysis, normalize });
    return { song, job: fullJob };
  };

  app.post("/", bodyLimit({ maxSize: maxBytes, onError: (c) => c.json({ error: "That file is over 200 MB" }, 413) }), async (c) => {
    checkQueueLimit(ctx);
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return badRequest("Pick an audio file first");
    const ext = extensionFor(file.name, file.type);
    if (!allowed.has(ext)) return badRequest(unsupported);
    const id = newId();
    const sourcePath = resolve(userDir("uploads"), `${id}${ext}`);
    await writeFile(sourcePath, Buffer.from(await file.arrayBuffer()));
    return c.json(start(sourcePath, id, titleFor(String(form?.get("title") ?? ""), file.name), String(form?.get("workspaceId") ?? "default"), form?.get("skipAnalysis") === "1", form?.get("normalize") === "1"), 201);
  });

  app.post("/chunked", async (c) => {
    checkQueueLimit(ctx);
    const body = await parseBody(c, ChunkedUpload);
    const chunk = takeChunk(body.chunkId);
    const ext = extensionFor(chunk.name, "");
    if (!allowed.has(ext) || chunk.size > maxBytes) {
      await rm(chunk.path, { force: true });
      return allowed.has(ext) ? c.json({ error: "That file is over 200 MB" }, 413) : badRequest(unsupported);
    }
    const id = newId();
    const sourcePath = resolve(userDir("uploads"), `${id}${ext}`);
    await moveFile(chunk.path, sourcePath);
    return c.json(start(sourcePath, id, titleFor(body.title ?? "", chunk.name), body.workspaceId, body.skipAnalysis, body.normalize, body.hidden), 201);
  });

  app.post("/notes", async (c) => {
    const { chunkId, title, grid } = await parseBody(c, NotesUpload);
    const { path } = takeChunk(chunkId);
    const id = newId();
    try {
      const [mp3, wav] = await Promise.all([toMp3(path), toWav48k(path)]);
      const duration = wavDuration(wav);
      if (duration < 1) return badRequest("That part is shorter than a second");
      if (duration > 600) return badRequest("Audio longer than 10 minutes cannot be used as a source");
      await Promise.all([writeFile(songMp3Path(id), mp3), writeFlac(wav, songMasterPath(id)), grid && saveNoteGrid(id, grid)]);
      const song = { ...importSong(id, title, "default", true), status: "done" as const, instrumental: true, duration, ...(grid ? { bpm: Math.round(grid.bpm), keyscale: grid.key.replace(":", " ") } : {}) };
      ctx.songs.insert(song, null);
      return c.json({ song }, 201);
    } finally {
      await rm(path, { force: true });
    }
  });

  return app;
}
