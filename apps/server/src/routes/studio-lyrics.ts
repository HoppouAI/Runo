import { Hono } from "hono";
import { StudioLyricsRequest, type StudioLyricsSetup } from "@runo/shared";
import { currentUserId } from "../auth/scope";
import type { AppContext } from "../context";
import type { StoredAsset } from "../db/repos/studio";
import { assetPath } from "../engine/studio-split";
import { lyricsAlignerPath } from "../setup/yue2-manifest";
import { studioLyrics } from "../studio/lyrics-jobs";
import { canWriteLyrics } from "../transcribe/qwen";
import { badRequest, notFound, parseBody } from "./validate";

const maxSeconds = 20 * 60;

export function studioLyricsRoutes(ctx: AppContext, recordings: (assetIds: string[]) => StoredAsset[]) {
  const app = new Hono();
  const jobs = studioLyrics();
  const setup = (): StudioLyricsSetup => ({ transcribes: canWriteLyrics(ctx.settings.get()), times: lyricsAlignerPath() !== null });

  app.get("/setup", (c) => c.json(setup()));

  app.post("/", async (c) => {
    const { clips, title, lyrics } = await parseBody(c, StudioLyricsRequest);
    if (jobs.busy(currentUserId())) return c.json({ error: "Let your other transcription finish first" }, 429);
    if (clips.reduce((sum, clip) => sum + clip.seconds, 0) > maxSeconds) return badRequest("That track is too long, the limit is 20 minutes");
    const files = new Map(recordings(clips.map((clip) => clip.assetId)).map((a) => [a.id, assetPath(a)]));
    const { transcribes, times } = setup();
    if (!lyrics.trim() && !transcribes) return badRequest("Nothing is set up to transcribe lyrics. Staff can pick it in Settings, under AI");
    if (lyrics.trim() && !times) return badRequest("Timing lyrics needs the lyrics aligner. Staff can download it in Settings, under AI");
    return c.json(jobs.start(currentUserId(), { clips: clips.map(({ assetId, ...clip }) => ({ ...clip, path: files.get(assetId) as string })), title, lyrics, settings: ctx.settings.get(), local: ctx.local }), 201);
  });

  app.get("/:id", (c) => c.json(jobs.state(c.req.param("id"), currentUserId()) ?? notFound("transcription")));

  app.delete("/:id", (c) => {
    jobs.drop(c.req.param("id"), currentUserId());
    return c.json({ ok: true });
  });

  return app;
}
