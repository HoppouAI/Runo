import { Hono } from "hono";
import { AssistModelsBody, AssistState, EnhanceRequest, LyricsRequest, RemoteModels, WhisperBody } from "@opensuno/shared";
import type { AppContext } from "../context";
import { badRequest, parseBody } from "./validate";
import { assistModelItems, installedAssistQualities, installedWhisperModels, vadModelInstalled, whisperModelItems } from "../setup/manifest";
import { remoteModelList } from "../assist/remote";

const isManagedItem = (item: { id: string }) => item.id.startsWith("assist:") || item.id.startsWith("whisper:");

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

  app.get("/models", (c) => {
    const downloads = ctx.downloader.items().filter(isManagedItem);
    const state: AssistState = {
      installed: installedAssistQualities(),
      downloads,
      downloading: downloads.some((item) => item.state === "downloading" || item.state === "pending"),
      loaded: ctx.local.loaded(),
      whisperInstalled: installedWhisperModels(),
      vadInstalled: vadModelInstalled(),
    };
    return c.json(state);
  });

  app.post("/models", async (c) => {
    const body = await parseBody(c, AssistModelsBody);
    const items = assistModelItems(body.model, body.quality);
    if (items.length === 0) badRequest("Unknown assist model or quality");
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(items);
    return c.json({ items: ctx.downloader.items().filter(isManagedItem) });
  });

  app.post("/whisper", async (c) => {
    const body = await parseBody(c, WhisperBody);
    const items = whisperModelItems(body.model);
    if (items.length === 0) badRequest("Unknown transcription model");
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(items);
    return c.json({ items: ctx.downloader.items().filter(isManagedItem) });
  });

  app.get("/remote-models", async (c) => {
    const settings = ctx.settings.get();
    const endpoint = settings.localEndpoint.trim();
    if (!endpoint) badRequest("Add the address of your local server first");
    const models = await remoteModelList(endpoint, settings.localApiKey, c.req.raw.signal);
    return c.json<RemoteModels>({ models });
  });

  return app;
}