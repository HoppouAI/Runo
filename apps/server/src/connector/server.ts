import { createWriteStream, mkdirSync, readFileSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createMcpHandler, McpServer, type AuthInfo } from "@modelcontextprotocol/server";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { ConnectorError, connectorPath, type ConnectorAccess, type ConnectorTool, type SitePart, type User } from "@runo/shared";
import type { AppContext } from "../context";
import { isRemote } from "../auth/middleware";
import { runAs } from "../auth/scope";
import { paths } from "../config";
import { newId } from "../db/database";
import { baseUrl } from "../routes/auth";
import { mediaRoutes } from "../routes/media";
import { chunkUploads } from "../uploads/chunks";
import { instructions, prompts } from "./guide";
import { Host, type HostParts } from "./host";
import { mixingGuide, mixingTools } from "./mixing-guide";
import { connectorScope, mayConnect, resourceMetadataUrl } from "./oauth";
import { studioHost } from "./studio-host";
import { studioKit } from "./studio-kit";
import { createTools } from "./tools/create";
import { libraryTools } from "./tools/library";
import { songTools } from "./tools/songs";
import { ConnectorLinks } from "./links";
import { ConnectorTasks } from "./tasks";

const playerUri = "ui://runo/player.html";
const playerType = "text/html;profile=mcp-app";
const maxUpload = 200 * 1024 * 1024;
const loopback = /^(localhost|127\.0\.0\.1|\[::1\])$/;

type Caller = { user: User; access: ConnectorAccess; base: string; headers: Record<string, string> };
type AnyTool = { tool: Omit<ConnectorTool<never>, "run">; run: (args: Record<string, unknown>, host: Host) => unknown };

const toolPart: Record<string, SitePart> = {
  create_song: "create",
  cover_song: "create",
  mashup_songs: "create",
  rework_song: "create",
  write_lyrics: "create",
  improve_styles: "create",
  write_score: "create",
  save_playlist: "library",
  save_note: "notes",
};

const hostOf = (origin: string) => {
  try {
    return new URL(origin).hostname;
  } catch {
    return "";
  }
};

function reply(result: unknown, structured: boolean) {
  const text = typeof result === "string" ? result : JSON.stringify(result ?? { ok: true }, (key, value: unknown) => (key === "art" ? undefined : value));
  return { content: [{ type: "text" as const, text }], ...(structured && result && typeof result === "object" ? { structuredContent: result as Record<string, unknown> } : {}) };
}

export function connectorServer(ctx: AppContext, api: Hono) {
  const parts: HostParts = { ctx, api, tasks: new ConnectorTasks(), links: new ConnectorLinks(ctx.db) };
  const media = mediaRoutes(ctx);
  const page = readFileSync(resolve(import.meta.dirname, "player.html"), "utf8");
  const plain: AnyTool[] = [...createTools, ...songTools, ...libraryTools].map((tool) => ({ tool, run: tool.run as AnyTool["run"] }));

  const toolsFor = async (access: ConnectorAccess, user: User) => {
    const sees = ctx.auth.parts(user);
    const studio: AnyTool[] = !sees.includes("studio") ? [] : (await studioKit.tools()).map((tool) => ({ tool, run: (args, host) => tool.run(args, studioHost(host)) }));
    const guide: AnyTool[] = studio.length > 0 ? mixingTools.map((tool) => ({ tool, run: tool.run as AnyTool["run"] })) : [];
    return [...plain.filter(({ tool }) => sees.includes(toolPart[tool.name] ?? "connector")), ...studio, ...guide].filter(({ tool }) => access === "full" || tool.read);
  };

  const handler = createMcpHandler(
    async ({ authInfo }) => {
      const { user, access, base, headers } = authInfo?.extra as Caller;
      const name = ctx.settings.server().loginName.trim() || "Runo";
      const server = new McpServer(
        { name: "runo", title: name, version: "1.0.0", websiteUrl: base, icons: [{ src: `${base}/favicon.svg`, mimeType: "image/svg+xml" }] },
        { instructions: instructions(studioKit.available, mixingGuide), capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [playerType] } } } },
      );
      for (const { tool, run } of await toolsFor(access, user)) {
        server.registerTool(
          tool.name,
          {
            title: tool.title,
            description: tool.description,
            inputSchema: tool.input,
            annotations: { title: tool.title, readOnlyHint: tool.read, destructiveHint: tool.danger, openWorldHint: tool.outside },
            ...(tool.player ? { _meta: { ui: { resourceUri: playerUri }, "ui/resourceUri": playerUri } } : {}),
          },
          async (args, call) => {
            const token = call.mcpReq._meta?.progressToken;
            let last = 0;
            const tell = (message: string, progress: number) => {
              if (token === undefined) return;
              last = Math.min(1, Math.max(last + 0.0001, progress));
              void call.mcpReq.notify({ method: "notifications/progress", params: { progressToken: token, progress: last, total: 1, message } }).catch(() => undefined);
            };
            const host = new Host(parts, user, base, headers, call.mcpReq.signal, tell);
            try {
              return reply(await run(args as Record<string, unknown>, host), tool.player);
            } catch (err) {
              const known = err instanceof ConnectorError || err instanceof HTTPException || (err instanceof Error && err.name === "ConnectorError");
              if (!known) console.error(`connector tool ${tool.name} failed`, err);
              return { content: [{ type: "text" as const, text: err instanceof Error && err.message ? err.message : "Runo hit an error" }], isError: true };
            }
          },
        );
      }
      for (const p of prompts) {
        if (p.studio && !studioKit.available) continue;
        server.registerPrompt(p.name, { title: p.title, description: p.description, argsSchema: z.object(p.args) }, (args) => p.build(args as Record<string, string | undefined>));
      }
      const ui = { csp: { resourceDomains: [base] }, prefersBorder: false };
      server.registerResource("player", playerUri, { title: "Song player", mimeType: playerType, _meta: { ui } }, () => ({ contents: [{ uri: playerUri, mimeType: playerType, text: page, _meta: { ui } }] }));
      return server;
    },
    { onerror: (err) => console.error("connector", err.message) },
  );

  const refuse = (c: Context, bad: boolean) => {
    const parts = [`resource_metadata="${resourceMetadataUrl(ctx, c)}"`, `scope="${connectorScope}"`, ...(bad ? [`error="invalid_token"`, `error_description="That key or sign in is wrong or has ended"`] : [])];
    return c.json({ error: bad ? "That key or sign in is wrong or has ended" : "Sign in or use a key from Settings, Connector" }, 401, { "www-authenticate": `Bearer ${parts.join(", ")}` });
  };

  const callerOf = (c: Context): Caller | Response => {
    const base = baseUrl(ctx, c);
    const headers = Host.headersOf(c, base);
    const bearer = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
    if (bearer) {
      const held = ctx.connector.resolve(bearer);
      const user = held && mayConnect(ctx, held.userId) ? ctx.auth.user(held.userId) : null;
      return held && user ? { user, access: held.access, base, headers } : refuse(c, true);
    }
    if (ctx.auth.mode(isRemote((n) => c.req.header(n))) !== "local") return refuse(c, false);
    const origin = c.req.header("origin");
    if ((origin && !loopback.test(hostOf(origin))) || c.req.header("sec-fetch-site") === "cross-site") return c.json({ error: "Pages on other sites need a key" }, 403);
    return { user: ctx.auth.localUser(), access: "full", base, headers };
  };

  const app = new Hono();
  app.use(`${connectorPath}/*`, cors({ origin: "*", exposeHeaders: ["www-authenticate", "mcp-protocol-version"] }));
  app.use(`${connectorPath}/*`, async (c, next) => {
    if (!ctx.settings.server().connectorOn) return c.json({ error: "Connections from other apps are turned off on this server" }, 403);
    await next();
  });

  app.all(connectorPath, async (c) => {
    if (c.req.method === "GET" && c.req.header("accept")?.includes("text/html")) return c.redirect("/settings/connector");
    const caller = callerOf(c);
    if (caller instanceof Response) return caller;
    const authInfo: AuthInfo = { token: "", clientId: caller.user.id, scopes: [connectorScope], extra: caller };
    return runAs(caller.user, () => handler.fetch(c.req.raw, { authInfo }));
  });

  const linked = (token: string) => {
    const link = parts.links.read(token);
    const user = link && mayConnect(ctx, link.user) ? ctx.auth.user(link.user) : null;
    return link && user ? { link, user } : null;
  };

  app.get(`${connectorPath}/files/:token/:name`, async (c) => {
    const held = linked(c.req.param("token"));
    if (!held || (held.link.does !== "media" && held.link.does !== "api")) return c.json({ error: "That link has ended" }, 404);
    const range = c.req.header("range");
    const from = held.link.does === "media" ? media : api;
    return runAs(held.user, () => from.request(held.link.path, { headers: range ? { range } : {} }));
  });

  app.on(["PUT", "POST"], `${connectorPath}/upload/:token`, (c) => c.json({ error: "Add a slash and the file's name to the end of the link, like /song.wav" }, 400));

  app.on(["PUT", "POST"], `${connectorPath}/upload/:token/:name`, async (c) => {
    const held = linked(c.req.param("token"));
    if (!held || (held.link.does !== "song" && held.link.does !== "asset")) return c.json({ error: "That link has ended, ask for a new one" }, 404);
    const body = c.req.raw.body;
    if (!body) return c.json({ error: "The file was empty" }, 400);
    mkdirSync(paths.tmp, { recursive: true });
    const file = resolve(paths.tmp, `connector-${newId()}`);
    let size = 0;
    const counter = new Transform({
      transform(chunk: Buffer, _enc, done) {
        size += chunk.length;
        done(size > maxUpload ? new Error("That file is over 200 MB") : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(body as never), counter, createWriteStream(file));
    } catch (err) {
      await rm(file, { force: true });
      return c.json({ error: err instanceof Error ? err.message : "The upload stopped" }, 413);
    }
    return runAs(held.user, async () => {
      const chunkId = await chunkUploads().adopt(held.user.id, c.req.param("name"), file, statSync(file).size);
      const { title, skipAnalysis } = JSON.parse(held.link.path) as { title: string; skipAnalysis: boolean };
      const [path, sent] = held.link.does === "asset" ? ["/studio/assets", { chunkId, name: title }] : ["/uploads/chunked", { chunkId, title: title || undefined, skipAnalysis }];
      const res = await api.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sent) });
      const text = await res.text();
      if (!res.ok) return c.json({ error: text }, 400);
      const made = JSON.parse(text) as { id?: string; song?: { id: string; title: string }; job?: { id: string } };
      return c.json(made.song ? { song: made.song.id, title: made.song.title, job: made.job?.id } : { asset: made.id });
    });
  });

  app.all(`${connectorPath}/*`, (c) => c.json({ error: "not found" }, 404));
  return app;
}
