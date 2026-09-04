import { Hono } from "hono";
import type { AppContext } from "../context";
import { settingsRoutes } from "./settings";
import { eventRoutes } from "./events";
import { engineRoutes } from "./engine";
import { setupRoutes } from "./setup";
import { songRoutes } from "./songs";
import { createRoutes } from "./create";
import { jobRoutes } from "./jobs";
import { workspaceRoutes } from "./workspaces";
import { playlistRoutes } from "./playlists";
import { uploadRoutes } from "./uploads";
import { voiceRoutes } from "./voices";
import { storageRoutes } from "./storage";
import { assistRoutes } from "./assist";
import { styleRoutes } from "./styles";
import { editRoutes } from "./edits";

export function apiRoutes(ctx: AppContext) {
  const api = new Hono();
  api.get("/health", (c) => c.json({ ok: true, time: new Date().toISOString() }));
  api.route("/settings", settingsRoutes(ctx));
  api.route("/events", eventRoutes(ctx));
  api.route("/engine", engineRoutes(ctx));
  api.route("/setup", setupRoutes(ctx));
  api.route("/songs", songRoutes(ctx));
  api.route("/create", createRoutes(ctx));
  api.route("/jobs", jobRoutes(ctx));
  api.route("/workspaces", workspaceRoutes(ctx));
  api.route("/playlists", playlistRoutes(ctx));
  api.route("/uploads", uploadRoutes(ctx));
  api.route("/voices", voiceRoutes(ctx));
  api.route("/storage", storageRoutes(ctx));
  api.route("/assist", assistRoutes(ctx));
  api.route("/styles", styleRoutes(ctx));
  api.route("/edits", editRoutes(ctx));
  return api;
}
