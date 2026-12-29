import type { Context } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { isRemote } from "../auth/middleware";
import { isStaff } from "../auth/scope";

const localAddress = /^(127\.|::1$|::ffff:127\.)/;
const localName = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/;

const fromHere = (c: Context) => localAddress.test((c.env as Partial<HttpBindings> | undefined)?.incoming?.socket?.remoteAddress ?? "");

export const atHome = (c: Context) => isStaff() && fromHere(c) && !isRemote((n) => c.req.header(n)) && localName.test(new URL(c.req.url).hostname);
