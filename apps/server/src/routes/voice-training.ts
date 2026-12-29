import { rm } from "node:fs/promises";
import { Hono } from "hono";
import { VoiceModelUpload, VoiceTrainRequest, type VoiceTrainingList } from "@runo/shared";
import type { AppContext } from "../context";
import { TrainingProblem } from "../voice-training/service";
import { takeChunk } from "./chunks";
import { badRequest, notFound, parseBody } from "./validate";

async function told<T>(fn: () => Promise<T> | T) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof TrainingProblem) return badRequest(err.message);
    throw err;
  }
}

export function voiceTrainingRoutes(ctx: AppContext) {
  const app = new Hono();
  const { voiceTrainings } = ctx;

  app.get("/", (c) => c.json({ trainings: voiceTrainings.list(), trainer: voiceTrainings.toolkit.state(), further: voiceTrainings.toolkit.further() } satisfies VoiceTrainingList));

  app.post("/", async (c) => {
    const body = await parseBody(c, VoiceTrainRequest);
    return c.json(await told(() => voiceTrainings.start(body)), 201);
  });

  app.post("/clips", async (c) => {
    const chunk = takeChunk((await parseBody(c, VoiceModelUpload)).chunkId);
    try {
      return c.json(await told(() => voiceTrainings.addClip(chunk.path, chunk.name)), 201);
    } finally {
      await rm(chunk.path, { force: true });
    }
  });

  app.delete("/clips/:id{[\\w-]{36}}", async (c) => {
    await voiceTrainings.removeClip(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.post("/:id/stop", (c) => c.json(voiceTrainings.stop(c.req.param("id")) ?? notFound("training")));
  app.post("/:id/resume", async (c) => c.json((await told(() => voiceTrainings.resume(c.req.param("id")))) ?? notFound("training")));

  app.delete("/:id", async (c) => {
    if (!(await voiceTrainings.remove(c.req.param("id")))) return notFound("training");
    return c.json({ ok: true });
  });

  return app;
}

export function voiceTrainerRoutes(ctx: AppContext) {
  const app = new Hono();
  const { toolkit } = ctx.voiceTrainings;

  app.get("/", (c) => c.json(toolkit.status()));

  app.post("/install", (c) => {
    if (ctx.voiceTrainings.active()) return badRequest("Wait for the voice that is training to finish");
    toolkit.install();
    return c.json(toolkit.status());
  });

  app.post("/cancel", (c) => {
    toolkit.cancel();
    return c.json(toolkit.status());
  });

  app.delete("/", async (c) => {
    if (ctx.voiceTrainings.active()) return badRequest("Wait for the voice that is training to finish");
    if (toolkit.state() === "installing") return badRequest("Cancel the install first");
    await toolkit.remove();
    return c.json(toolkit.status());
  });

  return app;
}
