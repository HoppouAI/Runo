import { Hono } from "hono";
import { StudioLinkRequest, webLink } from "@runo/shared";
import { currentUserId } from "../auth/scope";
import type { AppContext } from "../context";
import { studioLinks } from "../studio/link-jobs";
import { badRequest, notFound, parseBody } from "./validate";

export function studioLinkRoutes(ctx: AppContext) {
  const app = new Hono();
  const links = studioLinks(ctx);

  app.post("/", async (c) => {
    const url = webLink((await parseBody(c, StudioLinkRequest)).url);
    if (!url) return badRequest("That does not look like a link");
    if (links.busy(currentUserId())) return c.json({ error: "Let your other links finish first" }, 429);
    return c.json(links.start(currentUserId(), url), 201);
  });

  app.get("/:id", (c) => c.json(links.state(c.req.param("id"), currentUserId()) ?? notFound("link")));

  app.delete("/:id", (c) => {
    links.drop(c.req.param("id"), currentUserId());
    return c.json({ ok: true });
  });

  return app;
}
