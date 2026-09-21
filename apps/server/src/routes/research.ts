import { Hono } from "hono";
import { SearxngTestBody, type SearxngTestResult } from "@opensuno/shared";
import { badRequest, parseBody } from "./validate";
import { hostOf, searchWeb } from "../research/searxng";
import { rankCandidates } from "../research/lyrics";

export function researchRoutes() {
  const app = new Hono();

  app.post("/test", async (c) => {
    const { url } = await parseBody(c, SearxngTestBody);
    if (!url.trim()) badRequest("Type the address of your SearXNG server first");
    try {
      const hits = await searchWeb(url, "bohemian rhapsody lyrics", c.req.raw.signal, 12000);
      const ranked = rankCandidates(hits);
      const engines = [...new Set(hits.flatMap((hit) => hit.engine.split(/[\s,]+/)).filter(Boolean))].slice(0, 8);
      const first = ranked[0];
      return c.json({ results: hits.length, engines, sample: first ? hostOf(first.url) : "" } satisfies SearxngTestResult);
    } catch (err) {
      return badRequest(err instanceof Error ? err.message : String(err));
    }
  });

  return app;
}
