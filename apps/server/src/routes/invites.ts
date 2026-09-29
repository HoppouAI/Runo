import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { CreateInvite, InvitePatch, type User } from "@opensuno/shared";
import type { AppContext } from "../context";
import { currentUser, isStaff } from "../auth/scope";
import { notFound, parseBody } from "./validate";

export function inviteRoutes(ctx: AppContext) {
  const app = new Hono();

  const me = () => currentUser() as User;

  const checkCanInvite = (songLimit: number | undefined) => {
    if (isStaff()) return;
    const user = me();
    if (user.inviteId) throw new HTTPException(403, { message: "Invited accounts can't make their own invites" });
    const cap = ctx.settings.server().inviteSongCap;
    if (cap <= 0) throw new HTTPException(403, { message: "Only staff can make invites on this server" });
    if (songLimit !== undefined && songLimit > cap) throw new HTTPException(400, { message: `Invites can give at most ${cap} songs per person on this server` });
  };

  const owned = (id: string) => {
    const invite = ctx.auth.invites.get(id) ?? notFound("invite");
    if (invite.createdBy !== me().id && !isStaff()) throw new HTTPException(404, { message: "invite not found" });
    return invite;
  };

  app.get("/", (c) => c.json(isStaff() && c.req.query("all") === "1" ? ctx.auth.invites.list() : ctx.auth.invites.list(me().id)));

  app.post("/", async (c) => {
    if (!ctx.settings.server().loginRequired) throw new HTTPException(400, { message: "Turn on Require sign in first, without it nobody needs an invite" });
    const { songLimit, note } = await parseBody(c, CreateInvite);
    checkCanInvite(songLimit);
    return c.json(ctx.auth.invites.create(me().id, songLimit, note));
  });

  app.patch("/:id", async (c) => {
    const invite = owned(c.req.param("id"));
    const patch = await parseBody(c, InvitePatch);
    if (patch.songLimit !== undefined) checkCanInvite(patch.songLimit);
    return c.json(ctx.auth.invites.update(invite.id, patch) ?? notFound("invite"));
  });

  return app;
}
