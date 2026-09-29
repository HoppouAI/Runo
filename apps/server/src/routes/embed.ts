import { Hono, type Context } from "hono";
import type { AppContext } from "../context";
import { inviteEmbed, inviteImage, oembed, songEmbed, songImage } from "../embed/meta";
import { baseUrl } from "./auth";
import { notFound } from "./validate";

const png = (c: Context, body: Buffer) => c.body(new Uint8Array(body), 200, { "content-type": "image/png", "cache-control": "public, max-age=3600" });

export function embedRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/song/:file", async (c) => {
    const embed = songEmbed(ctx, c.req.param("file").replace(/\.png$/, ""), baseUrl(ctx, c));
    if (!embed) return notFound("shared song");
    return png(c, await songImage(embed));
  });

  app.get("/invite/:file", async (c) => {
    const image = inviteImage(inviteEmbed(ctx, c.req.param("file").replace(/\.png$/, "")));
    if (!image) return notFound("invite");
    return png(c, await image);
  });

  app.get("/oembed", (c) => {
    const data = oembed(ctx, c, c.req.query("url") ?? "");
    return data ? c.json(data) : notFound("page");
  });

  return app;
}
