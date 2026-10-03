import { HTTPException } from "hono/http-exception";
import type { AppContext } from "../context";
import { currentUser, isStaff } from "./scope";

export function checkMaintenance(ctx: AppContext) {
  const { maintenance, maintenanceMessage } = ctx.settings.server();
  if (!maintenance || isStaff()) return;
  const note = maintenanceMessage.trim();
  throw new HTTPException(503, { message: note ? `OpenSuno is down for maintenance: ${note}` : "OpenSuno is down for maintenance, creating is paused for now" });
}

export function checkQueueLimit(ctx: AppContext) {
  checkMaintenance(ctx);
  if (isStaff()) return;
  const limit = ctx.settings.server().maxQueuedPerUser;
  const waiting = ctx.jobs.active().length;
  if (limit > 0 && waiting >= limit) throw new HTTPException(429, { message: `You already have ${waiting} ${waiting === 1 ? "thing" : "things"} in the queue, wait for one to finish first` });
}

export function checkInviteQuota(ctx: AppContext, count: number) {
  const user = currentUser();
  if (!user || isStaff()) return;
  const quota = ctx.auth.quota(user);
  if (!quota) return;
  const left = Math.max(0, quota.songLimit - quota.songsUsed);
  if (count <= left) return;
  if (left === 0) throw new HTTPException(403, { message: `You've made all ${quota.songLimit} songs your invite covers, ask ${quota.inviterName} for more` });
  throw new HTTPException(403, { message: `Your invite has ${left} ${left === 1 ? "song" : "songs"} left, set Songs under More Options to ${left} or ask ${quota.inviterName} for more` });
}

export function spendInviteSongs(ctx: AppContext, count: number) {
  const user = currentUser();
  if (user && !isStaff() && user.inviteId) ctx.auth.users.addSongsUsed(user.id, count);
}
