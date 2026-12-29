import { randomBytes, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppContext } from "../context";
import { discordAuthorizeUrl, discordProfile, type DiscordApp } from "../auth/discord";
import type { InviteClaim } from "../auth/service";
import { actAsCookie, isRemote, requestHost, sessionCookie } from "../auth/middleware";
import { GuestKeyLogin, ImpersonateRequest, InvitePreview, JoinInvite, type User } from "@runo/shared";
import { HTTPException } from "hono/http-exception";
import { parseBody } from "./validate";
import { currentActor, currentUser } from "../auth/scope";

const stateCookie = "os_oauth";
const inviteCookie = "os_invite";
const nextCookie = "os_next";
const nextPages = /^\/(?:connect\?[^\s\\]{1,3000}|studio\/(?:join|preset)\/[\w-]{10,64})$/;

const remote = (c: Context) => isRemote((n) => c.req.header(n));

export function baseUrl(ctx: AppContext, c: Context) {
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

  const startSession = (c: Context, user: User) => {
    const old = getCookie(c, sessionCookie);
    if (old) ctx.auth.sessions.revoke(old);
    const session = ctx.auth.sessions.create(user.id, c.req.header("user-agent") ?? "");
    setCookie(c, sessionCookie, session.token, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/", maxAge: session.maxAge });
  };

  const claimFor = (c: Context, code: string, nickname: string): InviteClaim => {
    if (ctx.auth.mode(remote(c)) === "local") throw new HTTPException(400, { message: "This server does not need an invite, just open it" });
    const invite = ctx.auth.usableInvite(code);
    if (typeof invite === "string") throw new HTTPException(400, { message: invite });
    return { inviteId: invite.id, nickname };
  };

  const pendingClaim = (c: Context): InviteClaim | null => {
    const raw = getCookie(c, inviteCookie);
    deleteCookie(c, inviteCookie, { path: "/api/auth" });
    if (!raw) return null;
    try {
      const parsed = JoinInvite.parse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
      const invite = ctx.auth.usableInvite(parsed.code);
      return typeof invite === "string" ? null : { inviteId: invite.id, nickname: parsed.nickname };
    } catch {
      return null;
    }
  };

  app.get("/me", (c) => c.json(ctx.auth.state(currentUser(), remote(c), currentActor())));

  app.get("/invite/:code", (c) => {
    const s = ctx.settings.server();
    const invite = ctx.auth.usableInvite(c.req.param("code"));
    const base = { code: c.req.param("code"), discordReady: ctx.auth.discordReady(), loginName: s.loginName.trim() };
    if (ctx.auth.mode(remote(c)) === "local") return c.json(InvitePreview.parse({ ...base, valid: false, reason: "This server does not need an invite, just open it", inviterName: "", songLimit: 0 }));
    if (typeof invite === "string") return c.json(InvitePreview.parse({ ...base, valid: false, reason: invite, inviterName: "", songLimit: 0 }));
    return c.json(InvitePreview.parse({ ...base, code: invite.code, valid: true, reason: "", inviterName: invite.creatorName, songLimit: invite.songLimit, parts: invite.parts }));
  });

  app.post("/invite/guest", async (c) => {
    const { code, nickname } = await parseBody(c, JoinInvite);
    const { user, key } = ctx.auth.joinAsGuest(claimFor(c, code, nickname));
    startSession(c, user);
    return c.json({ key });
  });

  app.post("/invite/discord", async (c) => {
    const { code, nickname } = await parseBody(c, JoinInvite);
    if (!ctx.auth.discordReady()) throw new HTTPException(400, { message: "Discord login is not set up on this server, join with just a nickname" });
    claimFor(c, code, nickname);
    const packed = Buffer.from(JSON.stringify({ code, nickname })).toString("base64url");
    setCookie(c, inviteCookie, packed, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/api/auth", maxAge: 600 });
    return c.json({ url: "/api/auth/discord" });
  });

  app.post("/guest", async (c) => {
    const { key } = await parseBody(c, GuestKeyLogin);
    const user = ctx.auth.guestByKey(key);
    if (!user) throw new HTTPException(401, { message: "That key does not match any account" });
    if (user.role === "banned") throw new HTTPException(403, { message: "This account is banned" });
    startSession(c, user);
    return c.json(ctx.auth.state(user, remote(c)));
  });

  app.post("/guest/key", (c) => {
    const user = currentActor() ? null : currentUser();
    if (!user?.guest) throw new HTTPException(400, { message: "Only guest accounts have a sign in key" });
    return c.json({ key: ctx.auth.newGuestKey(user.id) });
  });

  app.get("/discord", (c) => {
    if (!ctx.auth.discordReady()) return c.redirect("/create?login_error=Discord+login+is+not+set+up+yet");
    const state = randomBytes(24).toString("base64url");
    setCookie(c, stateCookie, state, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/api/auth", maxAge: 600 });
    const next = c.req.query("next") ?? "";
    if (nextPages.test(next)) setCookie(c, nextCookie, Buffer.from(next).toString("base64url").slice(0, 3900), { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/api/auth", maxAge: 600 });
    else deleteCookie(c, nextCookie, { path: "/api/auth" });
    return c.redirect(discordAuthorizeUrl(discordApp(ctx, c), state));
  });

  app.get("/discord/callback", async (c) => {
    const expected = getCookie(c, stateCookie) ?? "";
    const next = Buffer.from(getCookie(c, nextCookie) ?? "", "base64url").toString("utf8");
    deleteCookie(c, stateCookie, { path: "/api/auth" });
    deleteCookie(c, nextCookie, { path: "/api/auth" });
    const code = c.req.query("code") ?? "";
    const state = c.req.query("state") ?? "";
    if (c.req.query("error")) return c.redirect("/create?login_error=Login+was+cancelled");
    if (!code || !expected || !same(state, expected)) return c.redirect("/create?login_error=That+login+link+expired,+try+again");
    try {
      const user = ctx.auth.signIn(await discordProfile(discordApp(ctx, c), code), remote(c), pendingClaim(c));
      if (user.role === "banned") return c.redirect("/create?login_error=This+account+is+banned");
      startSession(c, user);
      return c.redirect(nextPages.test(next) ? next : "/");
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
