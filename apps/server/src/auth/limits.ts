import { HTTPException } from "hono/http-exception";
import type { AppContext } from "../context";
import { isStaff } from "./scope";

export function checkQueueLimit(ctx: AppContext) {
  if (isStaff()) return;
  const limit = ctx.settings.server().maxQueuedPerUser;
  const waiting = ctx.jobs.active().length;
  if (limit > 0 && waiting >= limit) throw new HTTPException(429, { message: `You already have ${waiting} ${waiting === 1 ? "thing" : "things"} in the queue, wait for one to finish first` });
}
