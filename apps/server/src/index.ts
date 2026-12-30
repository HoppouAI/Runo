import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { HTTPException } from "hono/http-exception";
import { getCookie } from "hono/cookie";
import { compress } from "hono/compress";
import type { Context } from "hono";
import { letterIcon, siteIconHref } from "@runo/shared";
import { config } from "./config";
import { createContext } from "./context";
import { startPreloaded } from "./engine/preload";
import { apiRoutes } from "./routes";
import { startStudioSweep } from "./studio/keep";
import { mediaRoutes } from "./routes/media";
import { authMiddleware, isRemote, sessionCookie, staffGuard } from "./auth/middleware";
import { embedRoutes } from "./routes/embed";
import { withInviteMeta, withShareMeta } from "./embed/meta";
import { withSiteMeta } from "./embed/pages";
import { startServerMode } from "./offload/serve";
import { siteIconFile } from "./site-icon";
import { immutableAssets, jsonEtag, noStoreErrors } from "./http-cache";
import { connectorServer } from "./connector/server";
import { oauthRoutes } from "./connector/oauth";

const ctx = createContext();
const app = new Hono();

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  ctx.incidents.record("server", "request error", `${c.req.method} ${c.req.path}: ${err.message || "internal error"}`, err.stack ?? "");
  return c.json({ error: err.message || "internal error" }, 500);
});

app.use("*", compress());
app.use("*", noStoreErrors);

const guard = authMiddleware(ctx.auth, () => ctx.settings.server().publicUrl);
app.use("/api/*", guard);
app.use("/api/*", staffGuard);
app.use("/api/*", jsonEtag);
app.use("/media/*", guard);
const api = apiRoutes(ctx);
app.route("/api", api);
app.route("/media", mediaRoutes(ctx));
app.route("/embed", embedRoutes(ctx));
app.route("/", connectorServer(ctx, api));
app.route("/", oauthRoutes(ctx));
app.use("/connect", async (c, next) => {
  await next();
  c.header("x-frame-options", "DENY");
  c.header("content-security-policy", "frame-ancestors 'none'");
  c.header("referrer-policy", "no-referrer");
});

app.get("/site-icon", (c) => {
  const file = siteIconFile(ctx.settings.server().siteIcon);
  if (!file) return c.notFound();
  const headers: Record<string, string> = { "content-type": file.type, "cache-control": c.req.query("v") ? "public, max-age=31536000, immutable" : "no-cache", "x-content-type-options": "nosniff" };
  if (file.type === "image/svg+xml") headers["content-security-policy"] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
  return c.body(new Uint8Array(readFileSync(file.path)), 200, headers);
});

if (existsSync(config.webDist)) {
  const indexPath = resolve(config.webDist, "index.html");
  let index = { mtime: 0, html: "" };
  const indexHtml = () => {
    const mtime = statSync(indexPath, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (mtime !== index.mtime) index = { mtime, html: readFileSync(indexPath, "utf8") };
    return index.html;
  };
  const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  const withIcon = (html: string, href: string) => (href ? html.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${escapeHtml(href)}" />`) : html);
  const siteHtml = () => withIcon(indexHtml(), siteIconHref(ctx.settings.server().siteIcon));
  const pageHtml = (c: Context) => {
    const s = ctx.settings.server();
    const name = s.loginName.trim();
    const html = siteHtml();
    if (!name || ctx.auth.mode(isRemote((n) => c.req.header(n))) === "local") return html;
    const role = ctx.auth.fromToken(getCookie(c, sessionCookie))?.role;
    if (role === "staff" || role === "user") return html;
    const titled = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(name)}</title>`);
    return s.siteIcon ? titled : withIcon(titled, letterIcon(name));
  };
  const page = (c: Context) => c.html(withSiteMeta(ctx, c, pageHtml(c)));
  app.get("/", page);
  app.get("/index.html", page);
  app.use("/assets/*", immutableAssets);
  app.use("/*", serveStatic({ root: config.webDist }));
  app.get("/assets/*", (c) => c.notFound());
  app.get("/s/:token", async (c) => c.html(await withShareMeta(ctx, c, siteHtml())));
  app.get("/invite/:code", (c) => c.html(withInviteMeta(ctx, c, pageHtml(c))));
  app.get("/*", page);
}

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`runo server on http://${config.host}:${info.port}`);
  if ((ctx.settings.server().autoStartEngine || config.offload) && ctx.engine.status().state === "stopped") void ctx.engine.start();
  startPreloaded(ctx);
  startStudioSweep(ctx);
  ctx.voiceTrainings.begin();
});

if (config.offload) startServerMode(ctx);

if (config.host === "127.0.0.1") serve({ fetch: app.fetch, port: config.port, hostname: "::1" }).on("error", () => undefined);

const shutdown = () => {
  ctx.voiceTrainings.close();
  void Promise.all([ctx.engine.stop(), ctx.yue2.stop(), ctx.flash.stop()])
    .then(() => ctx.runo.stop())
    .finally(() => process.exit(0));
};
process.on("unhandledRejection", (err) => {
  console.error(err);
  ctx.incidents.record("server", "unhandled error", err instanceof Error ? err.message : String(err), err instanceof Error ? (err.stack ?? "") : "");
});
process.on("uncaughtExceptionMonitor", (err) => ctx.incidents.record("server", "server crash", err.message, err.stack ?? ""));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
