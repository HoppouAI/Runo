import { randomBytes, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppContext } from "../context";
import { discordAuthorizeUrl, discordProfile, type DiscordApp } from "../auth/discord";
import { actAsCookie, isRemote, requestHost, sessionCookie } from "../auth/middleware";
import { ImpersonateRequest } from "@opensuno/shared";
import { HTTPException } from "hono/http-exception";
import { parseBody } from "./validate";
import { currentActor, currentUser } from "../auth/scope";

const stateCookie = "os_oauth";

const remote = (c: Context) => isRemote((n) => c.req.header(n));

function baseUrl(ctx: AppContext, c: Context) {
  const configured = ctx.settings.server().publicUrl.trim().replace(/\/+$/, "");
  if (configured && remote(c)) return configured;
  const proto = (c.req.header("x-forwarded-proto") ?? new URL(c.req.url).protocol.replace(":", "")).split(",")[0]?.trim() || "http";
  return `${proto}://${requestHost((n) => c.req.header(n))}`;
}

function discordApp(ctx: AppContext, c: Context): DiscordApp {
  const s = ctx.settings.server();
  return { clientId: s.discordClientId.trim(), clientSecret: s.discordClientSecret.trim(), redirectUri: `${baseUrl(ctx, c)}/api/auth/discord/callback` };
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function authRoutes(ctx: AppContext) {
  const app = new Hono();
  const secure = (c: Context) => baseUrl(ctx, c).startsWith("https://");

  app.get("/me", (c) => c.json(ctx.auth.state(currentUser(), remote(c), currentActor())));

  app.get("/discord", (c) => {
    if (!ctx.auth.discordReady()) return c.redirect("/create?login_error=Discord+login+is+not+set+up+yet");
    const state = randomBytes(24).toString("base64url");
    setCookie(c, stateCookie, state, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/api/auth", maxAge: 600 });
    return c.redirect(discordAuthorizeUrl(discordApp(ctx, c), state));
  });

  app.get("/discord/callback", async (c) => {
    const expected = getCookie(c, stateCookie) ?? "";
    deleteCookie(c, stateCookie, { path: "/api/auth" });
    const code = c.req.query("code") ?? "";
    const state = c.req.query("state") ?? "";
    if (c.req.query("error")) return c.redirect("/create?login_error=Login+was+cancelled");
    if (!code || !expected || !same(state, expected)) return c.redirect("/create?login_error=That+login+link+expired,+try+again");
    try {
      const user = ctx.auth.signIn(await discordProfile(discordApp(ctx, c), code), remote(c));
      if (user.role === "banned") return c.redirect("/create?login_error=This+account+is+banned");
      const old = getCookie(c, sessionCookie);
      if (old) ctx.auth.sessions.revoke(old);
      const session = ctx.auth.sessions.create(user.id, c.req.header("user-agent") ?? "");
      setCookie(c, sessionCookie, session.token, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/", maxAge: session.maxAge });
      return c.redirect("/");
    } catch (err) {
      return c.redirect(`/create?login_error=${encodeURIComponent(err instanceof Error ? err.message : "Login failed")}`);
    }
  });

  app.post("/impersonate", async (c) => {
    const { userId } = await parseBody(c, ImpersonateRequest);
    const real = currentActor() ?? currentUser();
    if (real?.role !== "staff") throw new HTTPException(403, { message: "Only staff can view as someone else" });
    if (userId === real.id) throw new HTTPException(400, { message: "That is you" });
    const target = ctx.auth.user(userId);
    if (!target) throw new HTTPException(404, { message: "No such user" });
    setCookie(c, actAsCookie, target.id, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/", maxAge: 12 * 3600 });
    return c.json(ctx.auth.state(target, remote(c), real));
  });

  app.delete("/impersonate", (c) => {
    deleteCookie(c, actAsCookie, { path: "/" });
    return c.json({ ok: true });
  });

  app.post("/logout", (c) => {
    const token = getCookie(c, sessionCookie);
    if (token) ctx.auth.sessions.revoke(token);
    deleteCookie(c, sessionCookie, { path: "/" });
    deleteCookie(c, actAsCookie, { path: "/" });
    return c.json({ ok: true });
  });

  return app;
}
