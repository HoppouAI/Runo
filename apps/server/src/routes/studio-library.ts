import { Hono } from "hono";
import { z } from "zod";
import { maxStudioFolders, maxStudioMembers, StudioBulk, StudioFolderCreate, StudioFolderPatch, StudioLive, StudioOwner, StudioPlace, StudioPlay, StudioRights, StudioSpot, StudioView, type StudioBulkDone, type StudioInvite, type StudioSharing } from "@runo/shared";
import type { AppContext } from "../context";
import { currentUserId } from "../auth/scope";
import { StudioPresence } from "../studio/here";
import { purgeProject, throwAway } from "../studio/keep";
import { badRequest, notFound, parseBody } from "./validate";

const LinkRequest = z.object({ fresh: z.boolean().default(false) });
const clock = () => performance.timeOrigin + performance.now();

export function studioLibraryRoutes(ctx: AppContext) {
  const app = new Hono();
  const { studio } = ctx;
  const { folders, people } = studio;
  const presence = new StudioPresence((projectId, here) => ctx.events.emit({ type: "studioHere", projectId, here }, people.everyone(projectId)));

  const sharing = (id: string): StudioSharing => {
    const rights = people.rights(id, currentUserId());
    return {
      owner: people.person(people.owner(id)),
      members: people.members(id).map((m) => ({ ...people.person(m), rights: people.rights(id, m) })),
      mine: studio.owns(id),
      next: people.next(id) ? people.person(people.next(id)) : null,
      rights,
      token: rights.invite ? people.token(id) : "",
      linkRights: people.linkRights(id),
    };
  };
  const reach = (id: string) => (studio.can(id) ? id : notFound("project"));
  const own = (id: string) => (studio.can(id) && studio.owns(id) ? id : badRequest("Only the owner of this project can do that"));
  const tell = (id: string, label: string) => ctx.events.emit({ type: "studio", projectId: id, rev: 0, label, gone: false }, people.everyone(id));

  app.get("/folders", (c) => c.json(folders.list()));

  app.post("/folders", async (c) => {
    const body = await parseBody(c, StudioFolderCreate);
    if (folders.list().length >= maxStudioFolders) return badRequest(`You can have ${maxStudioFolders} folders, delete some first`);
    const problem = folders.problem(body.parentId);
    return problem ? badRequest(problem) : c.json(folders.create(body), 201);
  });

  app.patch("/folders/:id", async (c) => {
    const patch = await parseBody(c, StudioFolderPatch);
    const folder = folders.get(c.req.param("id")) ?? notFound("folder");
    const problem = patch.parentId === undefined ? "" : folders.problem(patch.parentId, folder);
    return problem ? badRequest(problem) : c.json(folders.update(folder.id, patch));
  });

  app.delete("/folders/:id", (c) => {
    folders.remove(c.req.param("id"));
    return c.json({ ok: true });
  });

  app.put("/projects/:id/place", async (c) => {
    const { folderId } = await parseBody(c, StudioPlace);
    if (folderId && !folders.get(folderId)) return notFound("folder");
    studio.place(reach(c.req.param("id")), folderId);
    return c.json({ ok: true });
  });

  app.post("/projects/bulk", async (c) => {
    const body = await parseBody(c, StudioBulk);
    if (body.action === "move" && body.folderId && !folders.get(body.folderId)) return notFound("folder");
    const ids = [...new Set(body.ids)].filter((id) => studio.can(id));
    const fits = body.action === "move" ? ids : ids.filter((id) => studio.owns(id));
    for (const id of fits) {
      if (body.action === "move") studio.place(id, body.folderId);
      else throwAway(ctx, id);
    }
    return c.json({ done: fits.length, kept: ids.length - fits.length } satisfies StudioBulkDone);
  });

  app.get("/trash", (c) => c.json(studio.trash()));

  app.delete("/trash", async (c) => {
    for (const { id } of studio.trash()) await purgeProject(ctx, id);
    return c.json({ ok: true });
  });

  app.delete("/trash/:id", async (c) => {
    if (!studio.owns(c.req.param("id"))) return notFound("project");
    await purgeProject(ctx, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.post("/projects/:id/restore", (c) => c.json({ ok: studio.restore(c.req.param("id")) || notFound("project") }));

  app.get("/projects/:id/people", (c) => c.json(sharing(reach(c.req.param("id")))));

  app.post("/projects/:id/link", async (c) => {
    const { fresh } = await parseBody(c, LinkRequest);
    const id = fresh ? own(c.req.param("id")) : reach(c.req.param("id"));
    studio.need(id, "invite");
    studio.openLink(id, fresh);
    return c.json(sharing(id));
  });

  app.delete("/projects/:id/link", (c) => {
    const id = own(c.req.param("id"));
    people.setToken(id, null);
    return c.json(sharing(id));
  });

  app.put("/projects/:id/link/rights", async (c) => {
    const rights = await parseBody(c, StudioRights);
    const id = own(c.req.param("id"));
    people.setLinkRights(id, rights);
    return c.json(sharing(id));
  });

  app.put("/projects/:id/people/:userId/rights", async (c) => {
    const rights = await parseBody(c, StudioRights);
    const id = own(c.req.param("id"));
    if (!people.setRights(id, c.req.param("userId"), rights)) return notFound("person");
    tell(id, "People");
    return c.json(sharing(id));
  });

  app.put("/projects/:id/owner", async (c) => {
    const { userId } = await parseBody(c, StudioOwner);
    const id = own(c.req.param("id"));
    if (!studio.handOver(id, userId, true)) return badRequest("You can only hand it over to someone who is in this project");
    tell(id, "People");
    return c.json(sharing(id));
  });

  app.delete("/projects/:id/people/:userId", (c) => {
    const id = reach(c.req.param("id"));
    const who = c.req.param("userId") === "me" ? currentUserId() : c.req.param("userId");
    if (who !== currentUserId()) own(id);
    if (who === people.owner(id)) {
      if (!studio.handOver(id)) return badRequest("Nobody else in this project can take it over, delete it instead");
    } else if (!people.drop(id, who)) return notFound("person");
    presence.drop(id, who);
    ctx.events.emit({ type: "studio", projectId: id, rev: 0, label: "Removed", gone: true }, [who]);
    tell(id, "People");
    return c.json({ ok: true });
  });

  app.post("/projects/:id/here", async (c) => {
    const spot = await parseBody(c, StudioSpot);
    const id = reach(c.req.param("id"));
    presence.note(id, people.person(currentUserId()), spot);
    return c.json(presence.here(id));
  });

  app.post("/projects/:id/live", async (c) => {
    const live = await parseBody(c, StudioLive);
    const id = reach(c.req.param("id"));
    if (live.take) studio.need(id, "edit");
    const to = presence.others(id, currentUserId(), live.clientId);
    if (to && to.length > 0) ctx.events.emit({ type: "studioLive", projectId: id, ...live }, to);
    return c.json({ ok: true });
  });

  app.get("/clock", (c) => {
    c.header("cache-control", "no-store");
    return c.json({ now: clock() });
  });

  app.post("/projects/:id/play", async (c) => {
    const play = await parseBody(c, StudioPlay);
    const id = reach(c.req.param("id"));
    const to = presence.synced(id, currentUserId(), play.clientId);
    if (to.length > 0) ctx.events.emit({ type: "studioPlay", projectId: id, ...play, stamp: Math.min(play.stamp, clock()) }, to);
    return c.json({ ok: true });
  });

  app.post("/projects/:id/view", async (c) => {
    const view = await parseBody(c, StudioView);
    const id = reach(c.req.param("id"));
    const to = presence.synced(id, currentUserId(), view.clientId);
    if (to.length > 0) ctx.events.emit({ type: "studioView", projectId: id, ...view }, to);
    return c.json({ ok: true });
  });

  app.get("/join/:token", (c) => {
    const found = people.byToken(c.req.param("token")) ?? notFound("invite");
    return c.json({ title: found.title, owner: people.person(found.ownerId), projectId: studio.can(found.id) ? found.id : "", rights: people.linkRights(found.id) } satisfies StudioInvite);
  });

  app.post("/join/:token", (c) => {
    const found = people.byToken(c.req.param("token")) ?? notFound("invite");
    if (!studio.can(found.id)) {
      if (people.members(found.id).length >= maxStudioMembers) return badRequest("This project is full");
      people.add(found.id, currentUserId());
      tell(found.id, "People");
    }
    return c.json({ projectId: found.id });
  });

  return app;
}
