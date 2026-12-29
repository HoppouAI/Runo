import type { MiddlewareHandler } from "hono";
import { sitePartLabels, type SitePart } from "@runo/shared";
import type { AuthService } from "./service";
import { currentUser } from "./scope";

type Rule = { path: RegExp; parts: readonly SitePart[]; reads?: boolean };

const making: readonly SitePart[] = ["create", "library"];

const rules: Rule[] = [
  { path: /^\/create(\/|$)/, parts: ["create"] },
  { path: /^\/assist\/(enhance|lyrics)$/, parts: ["create"] },
  { path: /^\/yue2(\/|$)/, parts: ["create"] },
  { path: /^\/(edits|voices|styles)(\/|$)/, parts: making },
  { path: /^\/songs\/[^/]+\/separate$/, parts: making },
  { path: /^\/share\/[^/]+\/remix$/, parts: making },
  { path: /^\/(uploads|youtube)(\/|$)/, parts: ["library", "create", "voice", "studio"] },
  { path: /^\/playlists(\/|$)/, parts: ["library"], reads: true },
  { path: /^\/studio(\/|$)/, parts: ["studio"], reads: true },
  { path: /^\/voice-training(\/|$)/, parts: ["voice"], reads: true },
  { path: /^\/voice-models\/convert$/, parts: ["voice"] },
  { path: /^\/voice-models(\/|$)/, parts: ["voice", "studio"], reads: true },
  { path: /^\/notes(\/|$)/, parts: ["notes"], reads: true },
  { path: /^\/connector(\/|$)/, parts: ["connector"], reads: true },
];

const looks = new Set(["GET", "HEAD"]);

export function partGuard(auth: AuthService): MiddlewareHandler {
  return async (c, next) => {
    const user = currentUser();
    const path = c.req.path.replace(/^\/api(?=\/)/, "");
    const rule = user?.inviteId ? rules.find((r) => (r.reads || !looks.has(c.req.method)) && r.path.test(path)) : undefined;
    const missing = user && rule ? auth.missingPart(user, rule.parts) : null;
    if (missing) return c.json({ error: `Your invite doesn't include ${sitePartLabels[missing.part]}, ask ${missing.ask} to add it`, part: missing.part }, 403);
    await next();
  };
}
