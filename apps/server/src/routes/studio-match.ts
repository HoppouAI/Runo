import { existsSync } from "node:fs";
import { Hono } from "hono";
import { studioListenFiles, StudioMatchRequest, type StudioMatchSetup } from "@runo/shared";
import { currentUserId } from "../auth/scope";
import { config, paths } from "../config";
import type { StoredAsset } from "../db/repos/studio";
import { assetPath } from "../engine/studio-split";
import { missingFiles } from "../setup/runo-manifest";
import { studioMatches } from "../studio/match/jobs";
import { badRequest, notFound, parseBody } from "./validate";

const maxSeconds = 20 * 60;
const base = () => `http://127.0.0.1:${config.runoPort}`;

async function setup(): Promise<StudioMatchSetup> {
  const missing = missingFiles(studioListenFiles.map((f) => f.path));
  const answers = await fetch(`${base()}/studio/status`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
  return { missing, listens: answers && missing.length < studioListenFiles.length, engine: answers };
}

export function studioMatchRoutes(recordings: (assetIds: string[]) => StoredAsset[]) {
  const app = new Hono();
  const jobs = studioMatches();

  app.get("/setup", async (c) => c.json(await setup()));

  app.post("/", async (c) => {
    const { reference, target, bpm, tune, follow, notes } = await parseBody(c, StudioMatchRequest);
    if (jobs.busy(currentUserId())) return c.json({ error: "Let your other matches finish first" }, 429);
    if ([reference, target].some((pieces) => pieces.reduce((sum, p) => sum + p.seconds, 0) > maxSeconds)) return badRequest("That is too long to match, the limit is 20 minutes");
    const files = new Map(recordings([...reference, ...target].map((p) => p.assetId)).map((a) => [a.id, assetPath(a)]));
    if ([...files.values()].some((path) => !existsSync(path))) return notFound("audio");
    const piece = ({ assetId, from, seconds }: StudioMatchRequest["target"][number]) =>({ path: files.get(assetId) as string, from, seconds });
    const { listens } = await setup();
    return c.json(jobs.start(currentUserId(), { reference: reference.map(piece), target: target.map(piece), bpm, tune, follow, notes, engine: listens ? base() : "", models: paths.commonModels }), 201);
  });

  app.get("/:id", (c) => c.json(jobs.state(c.req.param("id"), currentUserId()) ?? notFound("match")));

  app.delete("/:id", (c) => {
    jobs.drop(c.req.param("id"), currentUserId());
    return c.json({ ok: true });
  });

  return app;
}
