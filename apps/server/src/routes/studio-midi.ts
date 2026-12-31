import { resolve } from "node:path";
import { Hono } from "hono";
import { studioNoteFile, StudioMidiRequest, type StudioMidiSetup } from "@runo/shared";
import { currentUserId } from "../auth/scope";
import { config, paths } from "../config";
import type { StoredAsset } from "../db/repos/studio";
import { assetPath } from "../engine/studio-split";
import { missingFiles } from "../setup/runo-manifest";
import { studioMidi } from "../studio/midi-jobs";
import { badRequest, notFound, parseBody } from "./validate";

const base = () => `http://127.0.0.1:${config.runoPort}`;
const model = () => resolve(paths.commonModels, studioNoteFile.path.split("/")[1] as string);

async function setup(): Promise<StudioMidiSetup> {
  const engine = await fetch(`${base()}/studio/notes/status`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
  return { installed: missingFiles([studioNoteFile.path]).length === 0, engine };
}

export function studioMidiRoutes(recordings: (assetIds: string[]) => StoredAsset[]) {
  const app = new Hono();
  const jobs = studioMidi();

  app.get("/setup", async (c) => c.json(await setup()));

  app.post("/", async (c) => {
    const { assetId, from, seconds, mode } = await parseBody(c, StudioMidiRequest);
    if (jobs.busy(currentUserId())) return c.json({ error: "Let your other recordings finish first" }, 429);
    const [asset] = recordings([assetId]);
    if (!asset) return notFound("audio");
    const { installed, engine } = await setup();
    if (!installed) return badRequest("The note listener is not installed");
    if (!engine) return badRequest("The engine has to be running and up to date for this");
    return c.json(jobs.start(currentUserId(), { path: assetPath(asset), from, seconds, mode, engine: base(), model: model() }), 201);
  });

  app.get("/:id", (c) => c.json(jobs.state(c.req.param("id"), currentUserId()) ?? notFound("recording")));

  app.delete("/:id", (c) => {
    jobs.drop(c.req.param("id"), currentUserId());
    return c.json({ ok: true });
  });

  return app;
}
