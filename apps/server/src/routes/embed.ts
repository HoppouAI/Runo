import { Hono, type Context } from "hono";
import type { AppContext } from "../context";
import { inviteEmbed, inviteImage, oembed, songEmbed, songImage, songSheetImage, songVideo } from "../embed/meta";
import { shareVideo } from "../audio/share-video";
import { streamFile } from "./media";
import { notFound } from "./validate";

const png = (c: Context, body: Buffer) => c.body(new Uint8Array(body), 200, { "content-type": "image/png", "cache-control": "public, max-age=3600" });

export function embedRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/song/:file{[^/]+\\.mp4}", async (c) => {
    const embed = songEmbed(ctx, c.req.param("file").replace(/\.mp4$/, ""));
    const wish = embed && songVideo(embed);
    if (!wish) return notFound("shared song");
    return streamFile(await shareVideo(wish), c.req.header("range"), { "content-type": "video/mp4", "cache-control": "public, max-age=3600" });
  });

  app.get("/song/:file", async (c) => {
    const embed = songEmbed(ctx, c.req.param("file").replace(/\.png$/, ""));
    if (!embed) return notFound("shared song");
    return png(c, await songImage(embed));
  });

  app.get("/song/:token/:file", async (c) => {
    const embed = songEmbed(ctx, c.req.param("token"));
    const image = embed && (await songSheetImage(embed, c.req.param("file").replace(/\.png$/, "")));
    return image ? png(c, image) : notFound("picture");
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
