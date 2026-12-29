import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { maxPluginSeconds, pluginRate, StudioPluginOpen, StudioPluginRun, unpackPluginRun, type StudioPluginLibrary } from "@runo/shared";
import { isStaff, requireStaff } from "../auth/scope";
import { atHome as here } from "../studio/at-home";
import { pluginFolders, pluginLibrary } from "../studio/plugins/library";
import { closeWindow, openWindow, windowState } from "../studio/plugins/windows";
import { badRequest, notFound, parseBody } from "./validate";

const maxBytes = maxPluginSeconds * pluginRate * 8 + 2_000_000;
const said = (err: unknown) => (err instanceof Error ? err.message : "The plugin did not work");

export function studioPluginRoutes() {
  const app = new Hono();
  const library = pluginLibrary();
  const atHome = (c: Context) => void (here(c) || badRequest("Plugin windows only open on the computer that runs Runo"));

  const view = (c: Context): StudioPluginLibrary => {
    const manage = isStaff();
    return { stage: library.stage, error: manage ? library.error : "", plugins: library.list(), broken: manage ? library.broken() : [], folders: manage ? pluginFolders() : [], windows: here(c), manage };
  };

  app.get("/", (c) => c.json(view(c)));

  app.post("/refresh", (c) => {
    requireStaff();
    void library.refresh(true);
    return c.json(view(c));
  });

  app.post("/run", bodyLimit({ maxSize: maxBytes, onError: (c) => c.json({ error: "That part is too long for a plugin" }, 413) }), async (c) => {
    const packed = unpackPluginRun(new Uint8Array(await c.req.arrayBuffer()));
    const run = StudioPluginRun.safeParse(packed?.head);
    if (!packed || !run.success) return badRequest("That plugin request makes no sense");
    const plugin = library.plugin(run.data.id) ?? notFound("plugin");
    if (!plugin.instrument && packed.audio.length !== run.data.frames * 8) return badRequest("The audio does not match its length");
    try {
      const done = await library.run(run.data, packed.audio);
      return c.body(new Uint8Array(done), 200, { "content-type": "application/octet-stream", "cache-control": "no-store" });
    } catch (err) {
      return c.json({ error: `${plugin.name}: ${said(err)}` }, 500);
    }
  });

  app.post("/windows", async (c) => {
    const body = await parseBody(c, StudioPluginOpen);
    atHome(c);
    try {
      return c.json(openWindow(body), 201);
    } catch (err) {
      return badRequest(said(err));
    }
  });

  app.get("/windows/:id", (c) => {
    atHome(c);
    return c.json(windowState(c.req.param("id")) ?? notFound("window"));
  });

  app.delete("/windows/:id", (c) => {
    atHome(c);
    closeWindow(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/:id", (c) => c.json(library.plugin(c.req.param("id")) ?? notFound("plugin")));

  return app;
}
