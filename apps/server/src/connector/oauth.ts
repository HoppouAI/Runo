import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { connectorPath, ConnectorAsk, type ConnectorAskView } from "@runo/shared";
import type { AppContext } from "../context";
import { baseUrl } from "../routes/auth";
import type { ConnectorApp } from "./store";

export const connectorScope = "runo";
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const badSchemes = new Set(["javascript:", "data:", "vbscript:", "file:", "blob:", "about:", "view-source:", "filesystem:", "ws:", "wss:", "ftp:"]);
const registerWindowMs = 10 * 60 * 1000;
const registerMax = 100;

function parsed(uri: string) {
  try {
    return new URL(uri);
  } catch {
    return null;
  }
}

function safeRedirect(uri: string) {
  const url = parsed(uri);
  if (!url || url.hash || uri.length > 2000 || url.username || url.password || badSchemes.has(url.protocol)) return false;
  return url.protocol === "http:" ? loopbackHosts.has(url.hostname) : true;
}

const isLoopback = (url: URL) => url.protocol === "http:" && loopbackHosts.has(url.hostname);

function redirectAllowed(app: ConnectorApp, uri: string) {
  if (!safeRedirect(uri)) return false;
  if (app.redirects.includes(uri)) return true;
  const asked = parsed(uri);
  if (!asked || !isLoopback(asked)) return false;
  return app.redirects.some((r) => {
    const known = parsed(r);
    return !!known && isLoopback(known) && known.hostname === asked.hostname && known.pathname === asked.pathname && known.search === asked.search;
  });
}

function resourceFits(ctx: AppContext, c: Context, resource: string) {
  if (!resource) return true;
  const url = parsed(resource);
  if (!url || !["", connectorPath].includes(url.pathname.replace(/\/+$/, ""))) return false;
  const hosts = [baseUrl(ctx, c), ctx.settings.server().publicUrl.trim()].map((u) => parsed(u)?.host).filter(Boolean);
  return hosts.includes(url.host);
}

export function checkAsk(ctx: AppContext, c: Context, ask: ConnectorAsk): ConnectorAskView & { found: ConnectorApp | null; back: string } {
  const found = ctx.connector.app(ask.client_id);
  const base = { found, app: found?.name ?? "", host: "", local: false, back: "" };
  if (!found) return { ...base, valid: false, reason: "This app isn't known here anymore. Remove the connector in the app and add it again." };
  if (!redirectAllowed(found, ask.redirect_uri)) return { ...base, valid: false, reason: "The app sent a return address it never registered, so this was stopped." };
  const url = new URL(ask.redirect_uri);
  const view = { ...base, host: url.host || url.protocol.replace(":", ""), local: isLoopback(url) };
  if (ask.response_type !== "code") return { ...view, valid: false, reason: "The app asked for a sign in type this server doesn't use.", back: "unsupported_response_type" };
  if (ask.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(ask.code_challenge)) return { ...view, valid: false, reason: "The app didn't protect its sign in, so this was stopped.", back: "invalid_request" };
  if (!resourceFits(ctx, c, ask.resource)) return { ...view, valid: false, reason: "The app asked for a different server.", back: "invalid_target" };
  return { ...view, valid: true, reason: "" };
}

export function answerUrl(ctx: AppContext, c: Context, ask: ConnectorAsk, result: Record<string, string>) {
  const url = new URL(ask.redirect_uri);
  for (const [key, value] of Object.entries(result)) url.searchParams.set(key, value);
  if (ask.state) url.searchParams.set("state", ask.state);
  url.searchParams.set("iss", baseUrl(ctx, c));
  return url.toString();
}

function verifies(verifier: string, challenge: string) {
  if (!/^[\w.~-]{43,128}$/.test(verifier)) return false;
  const made = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const known = Buffer.from(challenge);
  return made.length === known.length && timingSafeEqual(made, known);
}

export function resourceMetadataUrl(ctx: AppContext, c: Context) {
  return `${baseUrl(ctx, c)}/.well-known/oauth-protected-resource${connectorPath}`;
}

export function oauthRoutes(ctx: AppContext) {
  const app = new Hono();
  let registered: number[] = [];
  const fail = (c: Context, error: string, description: string, status: 400 | 401 | 429 = 400) => c.json({ error, error_description: description }, status, { "cache-control": "no-store" });

  app.use("/.well-known/*", cors());
  app.use("/oauth/register", cors());
  app.use("/oauth/token", cors());
  app.use("/oauth/revoke", cors());
  app.use("/oauth/*", async (c, next) => {
    if (!ctx.settings.server().connectorOn) return c.json({ error: "temporarily_unavailable", error_description: "Connections from other apps are turned off on this server" }, 404);
    await next();
  });

  const resource = (c: Context) => {
    const base = baseUrl(ctx, c);
    return c.json({ resource: `${base}${connectorPath}`, authorization_servers: [base], scopes_supported: [connectorScope], bearer_methods_supported: ["header"], resource_name: ctx.settings.server().loginName.trim() || "Runo" });
  };
  const issuer = (c: Context) => {
    const base = baseUrl(ctx, c);
    return c.json({
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      revocation_endpoint: `${base}/oauth/revoke`,
      scopes_supported: [connectorScope],
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      authorization_response_iss_parameter_supported: true,
    });
  };
  const needed = () => ctx.settings.server().connectorOn && ctx.auth.discordReady() && !ctx.auth.forcedLocal();
  for (const path of ["/.well-known/oauth-protected-resource", `/.well-known/oauth-protected-resource${connectorPath}`]) app.get(path, (c) => (needed() ? resource(c) : c.json({ error: "not found" }, 404)));
  for (const path of ["/.well-known/oauth-authorization-server", `/.well-known/oauth-authorization-server${connectorPath}`]) app.get(path, (c) => (needed() ? issuer(c) : c.json({ error: "not found" }, 404)));
  app.all("/.well-known/*", (c) => c.json({ error: "not found" }, 404));

  app.post("/oauth/register", async (c) => {
    const now = Date.now();
    registered = registered.filter((t) => now - t < registerWindowMs);
    if (registered.length >= registerMax) return fail(c, "temporarily_unavailable", "Too many apps registered just now, try again in a few minutes", 429);
    const body = (await c.req.json().catch(() => null)) as { client_name?: unknown; redirect_uris?: unknown } | null;
    const redirects = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === "string") : [];
    if (redirects.length === 0 || redirects.length > 10 || !redirects.every(safeRedirect)) return fail(c, "invalid_redirect_uri", "Send 1 to 10 redirect addresses, https or a loopback address");
    const name = (typeof body?.client_name === "string" ? body.client_name : "").replace(/[^\p{L}\p{N}\p{P}\p{Zs}]/gu, "").trim().slice(0, 80) || "An app";
    const made = ctx.connector.addApp(name, redirects);
    if (!made) return fail(c, "temporarily_unavailable", "This server has too many apps registered", 429);
    registered.push(now);
    return c.json(
      { client_id: made.id, client_id_issued_at: Math.floor(now / 1000), client_name: made.name, redirect_uris: made.redirects, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: connectorScope },
      201,
      { "cache-control": "no-store" },
    );
  });

  app.get("/oauth/authorize", (c) => {
    const ask = ConnectorAsk.safeParse(c.req.query());
    if (!ask.success) return c.text("That sign in link is not valid", 400);
    const view = checkAsk(ctx, c, ask.data);
    if (!view.valid && view.back) return c.redirect(answerUrl(ctx, c, ask.data, { error: view.back, error_description: view.reason }));
    return c.redirect(`/connect?${new URLSearchParams(ask.data).toString()}`);
  });

  app.post("/oauth/token", async (c) => {
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const field = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");
    const found = ctx.connector.app(field("client_id"));
    if (!found) return fail(c, "invalid_client", "That app is not registered here", 401);
    const send = (pair: ReturnType<typeof ctx.connector.connect>) => c.json({ access_token: pair.access, token_type: "Bearer", expires_in: pair.expiresIn, refresh_token: pair.refresh, scope: connectorScope }, 200, { "cache-control": "no-store", pragma: "no-cache" });
    if (field("grant_type") === "authorization_code") {
      const code = ctx.connector.takeCode(field("code"));
      if (!code || code.appId !== found.id || code.redirect !== field("redirect_uri") || !verifies(field("code_verifier"), code.challenge)) return fail(c, "invalid_grant", "That code is wrong or expired, sign in again");
      if (!resourceFits(ctx, c, field("resource"))) return fail(c, "invalid_target", "That is a different server");
      if (!mayConnect(ctx, code.userId)) return fail(c, "invalid_grant", "That account can't connect apps");
      return send(ctx.connector.connect(code.userId, found, code.access, new URL(code.redirect).host || "this device"));
    }
    if (field("grant_type") === "refresh_token") {
      const pair = ctx.connector.refresh(field("refresh_token"), found.id);
      return pair ? send(pair) : fail(c, "invalid_grant", "That sign in has ended, sign in again");
    }
    return fail(c, "unsupported_grant_type", "Use authorization_code or refresh_token");
  });

  app.post("/oauth/revoke", async (c) => {
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    if (typeof body.token === "string") ctx.connector.revoke(body.token);
    return c.json({});
  });

  return app;
}

export function mayConnect(ctx: AppContext, userId: string) {
  const user = ctx.auth.user(userId);
  return !!user && (user.role === "staff" || user.role === "user") && !ctx.auth.missingPart(user, ["connector"]);
}
