import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import type { AuthService } from "./service";
import { isStaff, runAs } from "./scope";

export const sessionCookie = "os_session";
export const actAsCookie = "os_as";

const open = [/^\/api\/auth(\/|$)/, /^\/api\/health$/, /^\/media\/art(\/|$)/, /^\/api\/share\//, /^\/media\/share\//];
const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function hostOf(url: string) {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return "";
  }
}

export function requestHost(headers: (name: string) => string | undefined) {
  return (headers("x-forwarded-host") ?? headers("host") ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
}

const loopback = /^(127\.|::1$|::ffff:127\.|localhost$)/;

export function isRemote(headers: (name: string) => string | undefined) {
  if (headers("cf-connecting-ip") || headers("cf-ray")) return true;
  const forwarded = (headers("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return forwarded.some((ip) => !loopback.test(ip));
}

export function authMiddleware(auth: AuthService, publicUrl: () => string): MiddlewareHandler {
  return async (c, next) => {
    if (!safeMethods.has(c.req.method)) {
      const origin = c.req.header("origin");
      const allowed = [requestHost((n) => c.req.header(n)), hostOf(publicUrl())].filter(Boolean);
      if (c.req.header("sec-fetch-site") === "cross-site" || (origin && !allowed.includes(hostOf(origin)))) return c.json({ error: "Blocked a request from another site" }, 403);
    }
    const path = c.req.path;
    const real = auth.mode(isRemote((n) => c.req.header(n))) === "local" ? auth.localUser() : auth.fromToken(getCookie(c, sessionCookie));
    const target = real?.role === "staff" ? getCookie(c, actAsCookie) : undefined;
    const acting = target && target !== real?.id ? auth.user(target) : null;
    const user = acting ?? real;
    const run = () => runAs(user as NonNullable<typeof user>, next, acting ? real : null);
    if (open.some((re) => re.test(path))) return user ? run() : next();
    if (!user) return c.json({ error: "Sign in first" }, 401);
    if (user.role === "banned") return c.json({ error: "This account is banned" }, 403);
    if (user.role === "pending") return c.json({ error: "Your account is waiting for approval" }, 403);
    return run();
  };
}

const staffRules: [RegExp, RegExp][] = [
  [/^(POST|PUT|PATCH|DELETE)$/, /^\/api\/(engine|setup|loras|custom-models)(\/|$)/],
  [/^GET$/, /^\/api\/engine\/(logs|servers)$/],
  [/^GET$/, /^\/api\/setup\/hardware$/],
  [/^POST$/, /^\/api\/assist\/(models|whisper)$/],
  [/^GET$/, /^\/api\/assist\/remote-models$/],
  [/./, /^\/api\/(storage|research|users|voice-trainer)(\/|$)/],
];

export const staffGuard: MiddlewareHandler = async (c, next) => {
  if (!isStaff() && staffRules.some(([method, path]) => method.test(c.req.method) && path.test(c.req.path))) return c.json({ error: "Only staff can do that" }, 403);
  await next();
};
