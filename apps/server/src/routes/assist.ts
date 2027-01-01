import { Hono } from "hono";
import { AssistModelsBody, AssistState, EnhanceRequest, LyricsRequest, QwenAsrBody, RemoteModels, RemoteModelsQuery, WhisperBody } from "@runo/shared";
import type { AppContext } from "../context";
import { badRequest, parseBody, parseQuery } from "./validate";
import { assistModelItems, installedAssistQualities, installedWhisperModels, vadModelInstalled, whisperModelItems } from "../setup/manifest";
import { remoteModelList } from "../assist/remote";
import { openaiTarget } from "../assist/openai";
import { anthropicModelList } from "../assist/anthropic";
import { AssistError } from "../assist/common";
import { checkMaintenance } from "../auth/limits";
import { installedQwenAsr, qwenAsrItems } from "../transcribe/qwen";

const isManagedItem = (item: { id: string }) => /^(assist:|whisper:|model:common\/qwen3-asr-)/.test(item.id);

export function assistRoutes(ctx: AppContext) {
  const app = new Hono();

  app.post("/enhance", async (c) => {
    checkMaintenance(ctx);
    const body = await parseBody(c, EnhanceRequest);
    return c.json(await ctx.assist.enhance(body, c.req.raw.signal));
  });

  app.post("/lyrics", async (c) => {
    checkMaintenance(ctx);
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
      qwenAsrInstalled: installedQwenAsr(),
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

  app.post("/qwen-asr", async (c) => {
    const { model } = await parseBody(c, QwenAsrBody);
    ctx.downloader.clearFinished();
    ctx.downloader.enqueue(qwenAsrItems(model));
    return c.json({ items: ctx.downloader.items().filter(isManagedItem) });
  });

  app.get("/remote-models", async (c) => {
    const { target } = parseQuery(c, RemoteModelsQuery);
    const settings = ctx.settings.get();
    if (target === "whisper") {
      const endpoint = settings.whisperEndpoint.trim();
      if (!endpoint) badRequest("Add the address of your Whisper server first");
      const models = await remoteModelList(endpoint, settings.whisperApiKey, c.req.raw.signal);
      return c.json<RemoteModels>({ models });
    }
    if (target === "anthropic") {
      try {
        return c.json<RemoteModels>({ models: await anthropicModelList(settings, c.req.raw.signal) });
      } catch (err) {
        if (err instanceof AssistError) badRequest(err.message);
        throw err;
      }
    }
    if (target === "agent") {
      const endpoint = settings.agentEndpoint.trim();
      if (!endpoint) badRequest("Add the address of the score agent server first");
      const models = await remoteModelList(endpoint, settings.agentApiKey, c.req.raw.signal);
      return c.json<RemoteModels>({ models });
    }
    try {
      const { endpoint, apiKey } = openaiTarget(settings);
      const models = await remoteModelList(endpoint, apiKey, c.req.raw.signal);
      const filtered = settings.openaiMode === "official" ? models.filter((id) => /^(gpt-|o\d|whisper-)/.test(id)) : models;
      return c.json<RemoteModels>({ models: filtered });
    } catch (err) {
      if (err instanceof AssistError) badRequest(err.message);
      throw err;
    }
  });

  return app;
}