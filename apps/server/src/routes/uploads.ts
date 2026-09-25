import { extname, resolve } from "node:path";
import { writeFile } from "node:fs/promises";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppContext } from "../context";
import { userDir } from "../auth/folders";
import { newId } from "../db/database";
import { badRequest } from "./validate";
import { importSong } from "./import-song";
import { checkQueueLimit } from "../auth/limits";

const maxBytes = 200 * 1024 * 1024;
const allowed = new Set([".mp3", ".wav", ".flac", ".ogg", ".oga", ".opus", ".m4a", ".aac", ".webm", ".mp4", ".aiff", ".aif", ".wma"]);

export function uploadRoutes(ctx: AppContext) {
  const app = new Hono();

  app.post("/", bodyLimit({ maxSize: maxBytes, onError: (c) => c.json({ error: "That file is over 200 MB" }, 413) }), async (c) => {
    checkQueueLimit(ctx);
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return badRequest("Pick an audio file first");
    const ext = extname(file.name).toLowerCase() || (file.type.includes("webm") ? ".webm" : file.type.includes("ogg") ? ".ogg" : ".bin");
    if (!allowed.has(ext)) return badRequest("That file type is not supported, try mp3, wav, flac, ogg or m4a");
    const requestedTitle = String(form?.get("title") ?? "").trim();
    const title = (requestedTitle || file.name.replace(/\.[^.]+$/, "").trim() || "Upload").slice(0, 120);
    const workspaceId = String(form?.get("workspaceId") ?? "default");
    const id = newId();
    const sourcePath = resolve(userDir("uploads"), `${id}${ext}`);
    await writeFile(sourcePath, Buffer.from(await file.arrayBuffer()));
    const song = importSong(id, title, ctx.workspaces.get(workspaceId) ? workspaceId : "default");
    const job = ctx.jobs.insert(newId(), `Import ${title}`, { uploadId: id });
    ctx.songs.insert(song, job.id);
    ctx.events.emit({ type: "song", song });
    const fullJob = ctx.jobs.get(job.id) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    ctx.ingest.enqueue({ job: fullJob, songId: id, sourcePath, skipAnalysis: form?.get("skipAnalysis") === "1" });
    return c.json({ song, job: fullJob }, 201);
  });

  return app;
}
