import { Hono } from "hono";
import type { AppContext } from "../context";
import { settingsRoutes } from "./settings";
import { eventRoutes } from "./events";

export function apiRoutes(ctx: AppContext) {
  const api = new Hono();
  api.get("/health", (c) => c.json({ ok: true, time: new Date().toISOString() }));
  api.route("/settings", settingsRoutes(ctx));
  api.route("/events", eventRoutes(ctx));
  return api;
}
