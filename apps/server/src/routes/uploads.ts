import { extname, resolve } from "node:path";
import { writeFile } from "node:fs/promises";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Song } from "@opensuno/shared";
import type { AppContext } from "../context";
import { paths } from "../config";
import { newId, nowIso } from "../db/database";
import { badRequest } from "./validate";

const maxBytes = 200 * 1024 * 1024;
const allowed = new Set([".mp3", ".wav", ".flac", ".ogg", ".oga", ".opus", ".m4a", ".aac", ".webm", ".mp4", ".aiff", ".aif", ".wma"]);

function uploadSong(id: string, title: string, workspaceId: string): Song {
  return {
    id,
    title,
    caption: "",
    lyrics: "",
    instrumental: false,
    kind: "upload",
    taskType: "text2music",
    status: "queued",
    error: "",
    parentId: null,
    track: "",
    workspaceId,
    voiceId: null,
    modelTier: null,
    modelName: "",
    duration: 0,
    bpm: 0,
    keyscale: "",
    timesignature: "",
    vocalLanguage: "",
    seed: -1,
    liked: false,
    disliked: false,
    playCount: 0,
    hasLatent: false,
    artSeed: id,
    createdAt: nowIso(),
    deletedAt: null,
    requestJson: "{}",
  };
}

export function uploadRoutes(ctx: AppContext) {
  const app = new Hono();

  app.post("/", bodyLimit({ maxSize: maxBytes, onError: (c) => c.json({ error: "That file is over 200 MB" }, 413) }), async (c) => {
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return badRequest("Pick an audio file first");
    const ext = extname(file.name).toLowerCase() || (file.type.includes("webm") ? ".webm" : file.type.includes("ogg") ? ".ogg" : ".bin");
    if (!allowed.has(ext)) return badRequest("That file type is not supported, try mp3, wav, flac, ogg or m4a");
    const requestedTitle = String(form?.get("title") ?? "").trim();
    const title = (requestedTitle || file.name.replace(/\.[^.]+$/, "").trim() || "Upload").slice(0, 120);
    const workspaceId = String(form?.get("workspaceId") ?? "default");
    const id = newId();
    const sourcePath = resolve(paths.uploads, `${id}${ext}`);
    await writeFile(sourcePath, Buffer.from(await file.arrayBuffer()));
    const song = uploadSong(id, title, ctx.workspaces.get(workspaceId) ? workspaceId : "default");
    const job = ctx.jobs.insert(newId(), `Import ${title}`, { uploadId: id });
    ctx.songs.insert(song, job.id);
    ctx.events.emit({ type: "song", song });
    const fullJob = ctx.jobs.get(job.id) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    ctx.ingest.enqueue({ job: fullJob, songId: id, sourcePath });
    return c.json({ song, job: fullJob }, 201);
  });

  return app;
}
