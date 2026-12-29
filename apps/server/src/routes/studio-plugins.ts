import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { maxPluginSeconds, pluginRate, StudioPluginFolder, StudioPluginOpen, StudioPluginRun, StudioPluginTurn, StudioPluginUpload, unpackPluginRun, type StudioPluginLibrary } from "@runo/shared";
import { isStaff, requireStaff } from "../auth/scope";
import { atHome as here } from "../studio/at-home";
import { addedFolders, addFolder, dropFolder, pluginFolders } from "../studio/plugins/folders";
import { pluginLibrary } from "../studio/plugins/library";
import { addPluginFiles, pluginNameOf } from "../studio/plugins/upload";
import { closeWindow, openWindow, pickFolder, turnKnobs, windowState } from "../studio/plugins/windows";
import { takeChunk } from "./chunks";
import { badRequest, notFound, parseBody } from "./validate";

const maxBytes = maxPluginSeconds * pluginRate * 8 + 2_000_000;
const said = (err: unknown) => (err instanceof Error ? err.message : "The plugin did not work");

export function studioPluginRoutes() {
  const app = new Hono();
  const library = pluginLibrary();
  const atHome = (c: Context) => void (here(c) || badRequest("Plugin windows only open on the computer that runs Runo"));
  const owner = (c: Context) => void (here(c) || badRequest("Plugins can only be added on the computer that runs Runo"));
  const tried = async <T>(work: () => T | Promise<T>) => {
    try {
      return await work();
    } catch (err) {
      return badRequest(said(err));
    }
  };

  const view = (c: Context): StudioPluginLibrary => {
    const manage = isStaff();
    return { stage: library.stage, error: manage ? library.error : "", plugins: library.list(), broken: manage ? library.broken() : [], folders: manage ? pluginFolders() : [], added: manage ? addedFolders() : [], windows: here(c), manage };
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
      const done = await library.run(run.data, packed.audio, c.req.raw.signal);
      return c.body(new Uint8Array(done), 200, { "content-type": "application/octet-stream", "cache-control": "no-store" });
    } catch (err) {
      return c.json({ error: `${plugin.name}: ${said(err)}` }, 500);
    }
  });

  app.post("/windows", async (c) => {
    const body = await parseBody(c, StudioPluginOpen);
    atHome(c);
    return c.json(await tried(() => openWindow(body)), 201);
  });

  app.put("/windows/:id", async (c) => {
    const { values } = await parseBody(c, StudioPluginTurn);
    atHome(c);
    return c.json(turnKnobs(c.req.param("id"), values) ?? notFound("window"));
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

  app.post("/folders/pick", async (c) => {
    owner(c);
    return c.json({ path: await tried(pickFolder) });
  });

  app.post("/folders", async (c) => {
    const { path } = await parseBody(c, StudioPluginFolder);
    owner(c);
    await tried(() => addFolder(path));
    void library.refresh();
    return c.json(view(c));
  });

  app.delete("/folders", async (c) => {
    const { path } = await parseBody(c, StudioPluginFolder);
    owner(c);
    dropFolder(path);
    void library.refresh();
    return c.json(view(c));
  });

  app.post("/files", async (c) => {
    const { chunkId, files } = await parseBody(c, StudioPluginUpload);
    owner(c);
    const name = pluginNameOf(files.map((f) => f.path)) ?? badRequest("That is not a .vst3 plugin");
    const packed = takeChunk(chunkId);
    await tried(() => addPluginFiles(name, files, packed));
    return c.json(view(c));
  });

  app.get("/:id", (c) => c.json(library.plugin(c.req.param("id")) ?? notFound("plugin")));

  return app;
}
