import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { HTTPException } from "hono/http-exception";
import { getCookie } from "hono/cookie";
import type { Context } from "hono";
import { letterIcon } from "@opensuno/shared";
import { config } from "./config";
import { createContext } from "./context";
import { apiRoutes } from "./routes";
import { mediaRoutes } from "./routes/media";
import { authMiddleware, isRemote, sessionCookie, staffGuard } from "./auth/middleware";
import { embedRoutes } from "./routes/embed";
import { withInviteMeta, withShareMeta } from "./embed/meta";
import { startOffloadServer } from "./offload/serve";

const ctx = createContext();
const app = new Hono();

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  ctx.incidents.record("server", "request error", `${c.req.method} ${c.req.path}: ${err.message || "internal error"}`, err.stack ?? "");
  return c.json({ error: err.message || "internal error" }, 500);
});

const guard = authMiddleware(ctx.auth, () => ctx.settings.server().publicUrl);
app.use("/api/*", guard);
app.use("/api/*", staffGuard);
app.use("/media/*", guard);
app.route("/api", apiRoutes(ctx));
app.route("/media", mediaRoutes(ctx));
app.route("/embed", embedRoutes(ctx));

if (existsSync(config.webDist)) {
  const indexPath = resolve(config.webDist, "index.html");
  let index = { mtime: 0, html: "" };
  const indexHtml = () => {
    const mtime = statSync(indexPath, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (mtime !== index.mtime) index = { mtime, html: readFileSync(indexPath, "utf8") };
    return index.html;
  };
  const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  const pageHtml = (c: Context) => {
    const name = ctx.settings.server().loginName.trim();
    const html = indexHtml();
    if (!name || ctx.auth.mode(isRemote((n) => c.req.header(n))) === "local") return html;
    const role = ctx.auth.fromToken(getCookie(c, sessionCookie))?.role;
    if (role === "staff" || role === "user") return html;
    return html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(name)}</title>`).replace(/href="\/favicon\.svg"/, `href="${letterIcon(name)}"`);
  };
  const page = (c: Context) => c.html(pageHtml(c));
  app.get("/", page);
  app.get("/index.html", page);
  app.use("/*", serveStatic({ root: config.webDist }));
  app.get("/s/:token", (c) => c.html(withShareMeta(ctx, c, indexHtml())));
  app.get("/invite/:code", (c) => c.html(withInviteMeta(ctx, c, pageHtml(c))));
  app.get("/*", page);
}

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`opensuno server on http://${config.host}:${info.port}`);
  if ((ctx.settings.server().autoStartEngine || ctx.engine.isRemote() || config.offload) && ctx.engine.status().state === "stopped") void ctx.engine.start();
});

if (config.offload) startOffloadServer(ctx);

if (config.host === "127.0.0.1") serve({ fetch: app.fetch, port: config.port, hostname: "::1" }).on("error", () => undefined);

const shutdown = () => {
  void Promise.all([ctx.engine.stop(), ctx.yue2.stop()]).finally(() => process.exit(0));
};
process.on("unhandledRejection", (err) => {
  console.error(err);
  ctx.incidents.record("server", "unhandled error", err instanceof Error ? err.message : String(err), err instanceof Error ? (err.stack ?? "") : "");
});
process.on("uncaughtExceptionMonitor", (err) => ctx.incidents.record("server", "server crash", err.message, err.stack ?? ""));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
