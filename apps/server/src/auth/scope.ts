import { AsyncLocalStorage } from "node:async_hooks";
import { HTTPException } from "hono/http-exception";
import type { User } from "@opensuno/shared";

const store = new AsyncLocalStorage<User>();

export const localUserId = "local";

export function runAs<T>(user: User, fn: () => T): T {
  return store.run(user, fn);
}

export function currentUser(): User | null {
  return store.getStore() ?? null;
}

export function currentUserId(): string {
  return store.getStore()?.id ?? localUserId;
}

export function isStaff() {
  return store.getStore()?.role === "staff";
}

export function requireStaff() {
  if (!isStaff()) throw new HTTPException(403, { message: "Only staff can change this" });
}
