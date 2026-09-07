import { Hono } from "hono";
import { writeFile } from "node:fs/promises";
import { VoiceCreate, VoicePatch } from "@opensuno/shared";
import type { AppContext } from "../context";
import { badRequest, notFound, parseBody } from "./validate";
import { readLatent, removeVoiceRef, voiceRefPath } from "../audio/files";
import { VoiceRangeError, buildTimbreReference, normalizeRanges } from "../engine/timbre";

export function voiceRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) => c.json(ctx.voices.list()));

  app.post("/", async (c) => {
    const body = await parseBody(c, VoiceCreate);
    const song = ctx.songs.get(body.songId);
    if (!song || song.deletedAt) return notFound("song");
    if (song.status !== "done") return badRequest("That song is not finished yet");
    const latent = await readLatent(song.id);
    if (!latent) return badRequest("That song has no saved audio data, so it cannot become a voice");
    let ranges;
    try {
      ranges = normalizeRanges(body.ranges, song.duration);
    } catch (err) {
      if (err instanceof VoiceRangeError) return badRequest(err.message);
      throw err;
    }
    const voice = ctx.voices.create({ name: body.name.trim(), description: body.description.trim(), sourceSongId: song.id, artSeed: song.artSeed });
    await writeFile(voiceRefPath(voice.id), buildTimbreReference(latent, ranges));
    return c.json(voice, 201);
  });

  app.patch("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.voices.get(id)) return notFound("voice");
    const patch = await parseBody(c, VoicePatch);
    return c.json(ctx.voices.update(id, { name: patch.name?.trim(), description: patch.description?.trim(), favorite: patch.favorite }));
  });

  app.delete("/:id", async (c) => {
    const id = c.req.param("id");
    if (!ctx.voices.get(id)) return notFound("voice");
    ctx.voices.remove(id);
    await removeVoiceRef(id);
    return c.json({ ok: true });
  });

  return app;
}
