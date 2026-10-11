import { Hono } from "hono";
import { YoutubeImportRequest, YoutubeUrl, isYoutubeUrl } from "@opensuno/shared";
import type { AppContext } from "../context";
import { badRequest, parseBody } from "./validate";
import { newId } from "../db/database";
import { importSong } from "./import-song";
import { YoutubeError, youtubeInfo, youtubeVersion, ytdlpInstalled } from "../youtube/ytdlp";
import { checkQueueLimit } from "../auth/limits";

export function youtubeRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/status", async (c) => {
    const version = await youtubeVersion();
    return c.json({ ready: ytdlpInstalled() && !!version, version, binary: ytdlpInstalled() ? "yt-dlp" : "" });
  });

  app.post("/info", async (c) => {
    const { url } = await parseBody(c, YoutubeUrl);
    if (!isYoutubeUrl(url)) return badRequest("That does not look like a YouTube link");
    try {
      return c.json(await youtubeInfo(url));
    } catch (err) {
      if (err instanceof YoutubeError) return badRequest(err.message);
      throw err;
    }
  });

  app.post("/", async (c) => {
    const req = await parseBody(c, YoutubeImportRequest);
    checkQueueLimit(ctx);
    if (!isYoutubeUrl(req.url)) return badRequest("That does not look like a YouTube link");
    const workspaceId = ctx.workspaces.get(req.workspaceId) ? req.workspaceId : "default";
    const id = newId();
    const song = importSong(id, (req.title.trim() || "YouTube import").slice(0, 120), workspaceId);
    const job = ctx.jobs.insert(newId(), `Import ${song.title}`, { youtube: req.url.trim() });
    ctx.songs.insert(song, job.id);
    ctx.events.emit({ type: "song", song });
    const fullJob = ctx.jobs.get(job.id) ?? job;
    ctx.events.emit({ type: "job", job: fullJob });
    ctx.ingest.enqueue({ job: fullJob, songId: id, youtube: { url: req.url.trim() }, skipAnalysis: req.skipAnalysis, normalize: req.normalize });
    return c.json({ song, job: fullJob }, 201);
  });

  return app;
}
