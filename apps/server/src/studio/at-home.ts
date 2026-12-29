import type { Context } from "hono";
import { isRemote } from "../auth/middleware";
import { isStaff } from "../auth/scope";

export const atHome = (c: Context) => isStaff() && !isRemote((n) => c.req.header(n)) && /^(localhost|127\.|\[::1\])/.test(new URL(c.req.url).host);
