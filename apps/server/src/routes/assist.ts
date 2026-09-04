import { Hono } from "hono";
import { EnhanceRequest, LyricsRequest } from "@opensuno/shared";
import type { AppContext } from "../context";
import { parseBody } from "./validate";

export function assistRoutes(ctx: AppContext) {
  const app = new Hono();

  app.post("/enhance", async (c) => {
    const body = await parseBody(c, EnhanceRequest);
    return c.json(await ctx.assist.enhance(body, c.req.raw.signal));
  });

  app.post("/lyrics", async (c) => {
    const body = await parseBody(c, LyricsRequest);
    return c.json(await ctx.assist.lyrics(body, c.req.raw.signal));
  });

  return app;
}
