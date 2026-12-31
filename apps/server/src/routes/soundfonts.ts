import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { extname } from "node:path";
import { Hono } from "hono";
import { z } from "zod";
import type { StudioSoundFont } from "@runo/shared";
import type { AppContext } from "../context";
import { currentUserId } from "../auth/scope";
import { newId } from "../db/database";
import { fontExt } from "../db/repos/studio";
import { assetPath } from "../engine/studio-split";
import { museSoundPath } from "../studio/muse-font";
import { forgetSoundFont, soundFontSounds } from "../studio/soundfonts";
import { moveFile } from "../uploads/chunks";
import { takeChunk } from "./chunks";
import { streamFile } from "./media";
import { badRequest, notFound, parseBody } from "./validate";

const maxBytes = 500 * 1024 * 1024;
const NewFont = z.object({ chunkId: z.string().min(1), name: z.string().trim().max(200).default("") });

export function soundFontRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", async (c) => {
    const fonts = await Promise.all(
      ctx.studio.fonts().map(async ({ ext, userId, ...font }): Promise<StudioSoundFont | null> => {
        const path = assetPath({ id: font.id, ext, userId });
        if (!existsSync(path)) return null;
        return soundFontSounds(path).then(
          (sounds) => ({ ...font, sounds }),
          () => null,
        );
      }),
    );
    return c.json(fonts.filter((f) => f !== null));
  });

  app.get("/musescore/:bank/:program", async (c) => {
    const path = await museSoundPath(Number(c.req.param("bank")), Number(c.req.param("program")));
    if (!path) return notFound("sound");
    return streamFile(path, c.req.header("range"), { "content-type": "application/octet-stream", "cache-control": "private, max-age=604800" });
  });

  app.post("/", async (c) => {
    const body = await parseBody(c, NewFont);
    const chunk = takeChunk(body.chunkId);
    const refuse = async (message: string) => {
      await rm(chunk.path, { force: true });
      return badRequest(message);
    };
    if (extname(chunk.name).toLowerCase() !== fontExt) return refuse("Pick a SoundFont that ends in .sf2");
    if (chunk.size > maxBytes) return refuse("That SoundFont is over 500 MB");
    const problem = await soundFontSounds(chunk.path).then(
      () => "",
      (err: unknown) => (err instanceof Error ? err.message : "That SoundFont could not be read"),
    );
    forgetSoundFont(chunk.path);
    if (problem) return refuse(problem);
    const asset = { id: newId(), ext: fontExt };
    const path = assetPath(asset);
    await moveFile(chunk.path, path);
    const name = (body.name || chunk.name).replace(/\.[^.]+$/, "").trim() || "SoundFont";
    const saved = ctx.studio.addAsset({ ...asset, name, bytes: chunk.size });
    return c.json({ ...saved, sounds: await soundFontSounds(path) } satisfies StudioSoundFont, 201);
  });

  app.delete("/:id", async (c) => {
    const asset = ctx.studio.asset(c.req.param("id"));
    if (!asset || asset.ext !== fontExt) return notFound("SoundFont");
    if (asset.userId !== currentUserId()) return badRequest("That SoundFont belongs to someone you share a project with");
    if (ctx.studio.inUse(asset.id)) return badRequest("A project still uses that SoundFont");
    ctx.studio.removeAsset(asset.id);
    const path = assetPath(asset);
    forgetSoundFont(path);
    await rm(path, { force: true });
    return c.json({ ok: true });
  });

  return app;
}
