import { Hono } from "hono";
import { ConnectorAnswer, ConnectorAsk, connectorKeyLimit, ConnectorKeyCreate, connectorPath, type ConnectorAskView, type ConnectorNewKey, type ConnectorState } from "@runo/shared";
import type { AppContext } from "../context";
import { isRemote } from "../auth/middleware";
import { currentActor, currentUserId } from "../auth/scope";
import { answerUrl, checkAsk } from "../connector/oauth";
import { studioKit } from "../connector/studio-kit";
import { baseUrl } from "./auth";
import { badRequest, notFound, parseBody, parseQuery } from "./validate";

export function connectorRoutes(ctx: AppContext) {
  const app = new Hono();
  const own = () => {
    if (currentActor()) badRequest("Stop viewing as someone else first");
  };
  const on = () => {
    if (!ctx.settings.server().connectorOn) badRequest("Connections from other apps are turned off on this server");
  };

  app.get("/", (c) => {
    const s = ctx.settings.server();
    const publicUrl = s.publicUrl.trim().replace(/\/+$/, "");
    return c.json({
      on: s.connectorOn,
      url: `${baseUrl(ctx, c)}${connectorPath}`,
      publicUrl: publicUrl ? `${publicUrl}${connectorPath}` : "",
      open: ctx.auth.mode(isRemote((n) => c.req.header(n))) === "local",
      studio: studioKit.available,
      grants: currentActor() ? [] : ctx.connector.grants(currentUserId()),
    } satisfies ConnectorState);
  });

  app.post("/keys", async (c) => {
    own();
    on();
    const { name, access } = await parseBody(c, ConnectorKeyCreate);
    if (ctx.connector.keyCount(currentUserId()) >= connectorKeyLimit) return badRequest(`You can have up to ${connectorKeyLimit} keys, remove one first`);
    return c.json(ctx.connector.addKey(currentUserId(), name, access) satisfies ConnectorNewKey, 201);
  });

  app.delete("/grants/:id", (c) => {
    own();
    if (!ctx.connector.remove(currentUserId(), c.req.param("id"))) return notFound("connection");
    return c.json({ ok: true });
  });

  app.get("/ask", (c) => {
    on();
    const { valid, reason, app: name, host, local } = checkAsk(ctx, c, parseQuery(c, ConnectorAsk));
    return c.json({ valid, reason, app: name, host, local } satisfies ConnectorAskView);
  });

  app.post("/answer", async (c) => {
    own();
    on();
    const { ask, allow, access } = await parseBody(c, ConnectorAnswer);
    const view = checkAsk(ctx, c, ask);
    if (!view.valid || !view.found) return badRequest(view.reason);
    if (!allow) return c.json({ url: answerUrl(ctx, c, ask, { error: "access_denied" }) });
    const code = ctx.connector.makeCode({ userId: currentUserId(), appId: view.found.id, redirect: ask.redirect_uri, challenge: ask.code_challenge, access });
    return c.json({ url: answerUrl(ctx, c, ask, { code }) });
  });

  return app;
}
