import { rm } from "node:fs/promises";
import { Hono } from "hono";
import { VoiceConvertRequest, VoiceModelPatch, VoiceModelUpload, type VoiceModelList } from "@runo/shared";
import { hasSongAudio } from "../audio/files";
import type { AppContext } from "../context";
import { startVoiceSong } from "../engine/voice-start";
import { VoiceFileError } from "../voice-models/pickle";
import { takeChunk } from "./chunks";
import { badRequest, notFound, parseBody } from "./validate";

const maxBytes = 600 * 1024 * 1024;

export function voiceModelRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json({ voices: ctx.voiceModels.list(), setup: ctx.voiceModels.setup(), missing: ctx.voiceModels.missing() } satisfies VoiceModelList));

  app.post("/", async (c) => {
    const chunk = takeChunk((await parseBody(c, VoiceModelUpload)).chunkId);
    try {
      if (!/\.(pth|pt|gguf)$/i.test(chunk.name)) return badRequest("Pick the .pth HSVC made or a voice .gguf");
      if (chunk.size > maxBytes) return badRequest("That file is over 600 MB, a finished voice is much smaller. Pick the one HSVC saves in the voice's log folder, not a training checkpoint");
      return c.json(await ctx.voiceModels.add(chunk.path, chunk.name), 201);
    } catch (err) {
      if (err instanceof VoiceFileError) return badRequest(err.message);
      throw err;
    } finally {
      await rm(chunk.path, { force: true });
    }
  });

  app.post("/convert", async (c) => {
    const body = await parseBody(c, VoiceConvertRequest);
    const source = ctx.songs.get(body.songId);
    if (!source || source.status !== "done" || !hasSongAudio(source.id)) return notFound("song");
    if (!ctx.workspaces.get(body.workspaceId)) body.workspaceId = source.workspaceId;
    const made = startVoiceSong(ctx, source, body);
    if ("problem" in made) return badRequest(made.problem);
    return c.json(made, 201);
  });

  app.patch("/:id", async (c) => {
    const patch = await parseBody(c, VoiceModelPatch);
    return c.json(ctx.voiceModels.update(c.req.param("id"), patch) ?? notFound("voice"));
  });

  app.delete("/:id", async (c) => {
    if (!ctx.voiceModels.get(c.req.param("id"))) return notFound("voice");
    await ctx.voiceModels.remove(c.req.param("id"));
    return c.json({ ok: true });
  });

  return app;
}
